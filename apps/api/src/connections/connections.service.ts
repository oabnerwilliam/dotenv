import { randomUUID } from 'node:crypto';
import {
  CONNECTION_LIMIT,
  type ConnectionCreate,
  type ConnectionUpdate,
  type ConnectionView,
  type ProviderInfo,
  type RepositoryList,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import {
  type CodeProvider,
  isCodeProvider,
  isTrackerProvider,
  type ProviderConnection,
  ProviderError,
  type TrackerProvider,
  type ProviderEntry,
} from '../adapters/types';
import { assertStillAdmin } from '../auth/assert-still-admin';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { lockTeam } from '../common/lock-team';
import { ENV, type Env } from '../config/env';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertSafeBaseUrl, type Resolver } from './base-url';
import { decryptToken, encryptToken, type KeyRing, parseKeyRing } from './crypto';
import { withTimeout } from '../common/with-timeout';

export const BASE_URL_RESOLVER = Symbol('BASE_URL_RESOLVER');

// Nunca inclui `credentialCipher`: a credencial não sai da API.
const VIEW_FIELDS = {
  id: true,
  kind: true,
  provider: true,
  name: true,
  baseUrl: true,
  state: true,
  lastCheckedAt: true,
} satisfies Prisma.ConnectionSelect;

type Row = Prisma.ConnectionGetPayload<{ select: typeof VIEW_FIELDS }>;

const NAME_TAKEN = 'Já existe uma conexão com este nome.';
const TEST_TIMEOUT_MS = 15_000;
// A lista de repositórios muda pouco e o painel de serviços a pede a cada abertura: guardá-la por
// um minuto poupa a plataforma (e o limite de requisições da equipe).
const REPOSITORIES_TTL_MS = 60_000;
const CACHE_MAX = 200;

const PROVIDER_REASON_MESSAGE: Record<ProviderError['reason'], string> = {
  ok: 'Não foi possível ler os repositórios.',
  invalid_credential: 'A plataforma recusou o token. Edite a conexão e cole um token válido.',
  no_access: 'O token não tem acesso à lista de repositórios.',
  rate_limited: 'A plataforma atingiu o limite de requisições. Tente de novo em alguns minutos.',
  unavailable: 'Não foi possível falar com a plataforma. Confira a conexão e tente de novo.',
};

interface CachedRepositories {
  // Muda quando o token ou o endereço mudam: aí a lista guardada não vale mais.
  fingerprint: string;
  expiresAt: number;
  value: RepositoryList;
}

// Toda consulta daqui filtra pela equipe de quem chama: é a barreira entre as equipes. O log traz
// só ids: nunca o token, o endereço nem o corpo da requisição.
@Injectable()
export class ConnectionsService {
  private readonly logger = new Logger(ConnectionsService.name);
  private readonly keys: KeyRing;
  private readonly repositoriesCache = new Map<string, CachedRepositories>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProviderRegistry,
    @Inject(ENV) private readonly env: Env,
    @Inject(BASE_URL_RESOLVER) private readonly resolve: Resolver,
  ) {
    this.keys = parseKeyRing(
      env.CONNECTION_ENCRYPTION_KEY,
      env.CONNECTION_ENCRYPTION_KEY_VERSION,
      env.CONNECTION_ENCRYPTION_OLD_KEYS,
    );
  }

  listProviders(): ProviderInfo[] {
    return this.providers.list();
  }

  async list(teamId: string): Promise<ConnectionView[]> {
    const rows = await this.prisma.connection.findMany({
      where: { teamId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: VIEW_FIELDS,
    });
    // Ordenado aqui, no alfabeto do português; nomes iguais seguem do mais antigo ao mais novo.
    return rows
      .map((row) => this.toView(row))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  async create(actor: Actor, input: ConnectionCreate): Promise<ConnectionView> {
    const entry = this.findProvider(input.provider, input.kind);
    await this.checkBaseUrl(entry, input.baseUrl);

    // O id nasce aqui: ele é o dado associado da cifra, então o token precisa ser cifrado antes
    // da gravação.
    const id = randomUUID();
    const credentialCipher = encryptToken(input.token, this.keys, id);

    const row = await this.write(actor, async (tx) => {
      const count = await tx.connection.count({ where: { teamId: actor.teamId } });
      if (count >= CONNECTION_LIMIT) {
        throw new AppError(
          'CONFLICT',
          `Sua equipe já tem ${CONNECTION_LIMIT} conexões. Remova uma para criar outra.`,
        );
      }
      return tx.connection.create({
        data: {
          id,
          teamId: actor.teamId,
          kind: input.kind,
          provider: input.provider,
          name: input.name,
          baseUrl: input.baseUrl,
          credentialCipher,
        },
        select: VIEW_FIELDS,
      });
    });
    this.logger.log(`Conexão ${id} criada na equipe ${actor.teamId}.`);
    return this.toView(row);
  }

  async update(actor: Actor, id: string, input: ConnectionUpdate): Promise<ConnectionView> {
    assertId(id);
    const seen = await this.findOwned(actor.teamId, id);
    const entry = this.providers.get(seen.provider);
    // Só reconfere o endereço quando mudou: um endereço já aceito não deve travar a troca do
    // nome, por exemplo se o DNS dele estiver fora do ar.
    const validated = input.baseUrl !== seen.baseUrl;
    if (validated) {
      if (entry) await this.checkBaseUrl(entry, input.baseUrl);
      // Plataforma que saiu do registro: sem regras dela, vale ao menos a proteção contra SSRF.
      else if (input.baseUrl) await this.assertSafe(input.baseUrl);
    } else if (entry) {
      this.checkBaseUrlShape(entry, input.baseUrl);
    }
    const encrypted = input.token ? encryptToken(input.token, this.keys, id) : undefined;

    const row = await this.write(actor, async (tx) => {
      // Lido de novo com a equipe travada: duas edições ao mesmo tempo comparam com o que está
      // gravado de verdade.
      const current = await tx.connection.findFirst({
        where: { id, teamId: actor.teamId },
        select: { baseUrl: true },
      });
      if (!current) throw connectionNotFound();
      const baseUrlChanged = input.baseUrl !== current.baseUrl;
      // O endereço gravado mudou entre a conferência e a trava, e o novo não foi conferido.
      if (baseUrlChanged && !validated) {
        throw new AppError('STATE_CHANGED', 'A conexão mudou. Recarregue a lista e tente de novo.');
      }

      const data: Prisma.ConnectionUpdateManyMutationInput = {
        name: input.name,
        baseUrl: input.baseUrl,
      };
      // Trocar o token ou o endereço invalida o resultado do último teste.
      if (encrypted || baseUrlChanged) {
        data.state = 'unchecked';
        data.lastCheckedAt = null;
      }
      if (encrypted) data.credentialCipher = encrypted;
      await tx.connection.updateMany({ where: { id, teamId: actor.teamId }, data });
      return tx.connection.findFirstOrThrow({
        where: { id, teamId: actor.teamId },
        select: VIEW_FIELDS,
      });
    });
    this.logger.log(`Conexão ${id} editada na equipe ${actor.teamId}.`);
    return this.toView(row);
  }

  async remove(actor: Actor, id: string): Promise<ConnectionView> {
    assertId(id);
    const row = await this.removeRow(actor, id);
    this.logger.log(`Conexão ${id} removida da equipe ${actor.teamId}.`);
    return this.toView(row);
  }

  private async removeRow(actor: Actor, id: string): Promise<Row> {
    try {
      return await this.removeInTransaction(actor, id);
    } catch (error) {
      // Um projeto passou a usar a conexão entre a conferência e a remoção: a chave estrangeira
      // recusa.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw inUse([]);
      }
      throw error;
    }
  }

  private removeInTransaction(actor: Actor, id: string): Promise<Row> {
    return this.write(actor, async (tx) => {
      const found = await tx.connection.findFirst({
        where: { id, teamId: actor.teamId },
        select: VIEW_FIELDS,
      });
      if (!found) throw connectionNotFound();
      // Arquivados contam: reativá-los não pode deixar um projeto apontando para o nada.
      const users = await tx.project.findMany({
        where: {
          teamId: actor.teamId,
          OR: [{ codeConnectionId: id }, { trackerConnectionId: id }],
        },
        select: { name: true },
        orderBy: { name: 'asc' },
      });
      if (users.length > 0) throw inUse(users.map((project) => project.name));
      await tx.connection.deleteMany({ where: { id, teamId: actor.teamId } });
      return found;
    });
  }

  // Pede ao adaptador da plataforma que confira a credencial. Sem adaptador, recusa.
  async test(actor: Actor, id: string): Promise<ConnectionView> {
    assertId(id);
    const connection = await this.prisma.connection.findFirst({
      where: { id, teamId: actor.teamId },
      select: { ...VIEW_FIELDS, credentialCipher: true },
    });
    if (!connection) throw connectionNotFound();

    const adapter = this.providers.get(connection.provider)?.adapter;
    if (!adapter) {
      throw new AppError(
        'CONFLICT',
        'O teste de conexão desta plataforma ainda não está disponível.',
      );
    }

    const token = this.openToken(connection.credentialCipher, id);

    let state;
    try {
      state = await withTimeout(
        adapter.validateCredential({ baseUrl: connection.baseUrl, token }),
        TEST_TIMEOUT_MS,
      );
    } catch (error) {
      // Só o tipo do erro vai para o log: a mensagem de uma plataforma poderia citar o token.
      this.logger.warn(`Falha ao testar a conexão ${id}: ${(error as Error).name}.`);
      throw new AppError(
        'CONFLICT',
        'Não foi possível falar com a plataforma. Confira a conexão e tente de novo.',
      );
    }

    const { count } = await this.prisma.connection.updateMany({
      where: { id, teamId: actor.teamId },
      data: { state, lastCheckedAt: new Date() },
    });
    if (count === 0) throw connectionNotFound();
    return this.toView(
      await this.prisma.connection.findFirstOrThrow({
        where: { id, teamId: actor.teamId },
        select: VIEW_FIELDS,
      }),
    );
  }

  // Chave perdida ou trocada sem a antiga: o problema é nosso, não da plataforma.
  private openToken(cipher: string, id: string): string {
    try {
      return decryptToken(cipher, this.keys, id);
    } catch {
      this.logger.warn(`Não foi possível abrir a credencial da conexão ${id}.`);
      throw new AppError(
        'CONFLICT',
        'Não foi possível abrir o token salvo. Edite a conexão e cole o token de novo.',
      );
    }
  }

  /** Os repositórios que a conexão de código enxerga, pela plataforma e com cache curto. */
  async listRepositories(teamId: string, id: string): Promise<RepositoryList> {
    assertId(id);
    const connection = await this.prisma.connection.findFirst({
      where: { id, teamId, kind: 'code' },
      select: { provider: true, baseUrl: true, credentialCipher: true },
    });
    if (!connection) throw connectionNotFound();

    const adapter = this.providers.get(connection.provider, 'code')?.adapter;
    if (!isCodeProvider(adapter)) {
      throw new AppError(
        'CONFLICT',
        'A lista de repositórios desta plataforma ainda não está disponível.',
      );
    }

    const fingerprint = `${connection.credentialCipher}|${connection.baseUrl ?? ''}`;
    const hit = this.repositoriesCache.get(id);
    if (hit && hit.fingerprint === fingerprint && hit.expiresAt > Date.now()) return hit.value;

    const token = this.openToken(connection.credentialCipher, id);
    let value: RepositoryList;
    try {
      value = await withTimeout(
        adapter.listRepositories({ baseUrl: connection.baseUrl, token }),
        TEST_TIMEOUT_MS,
      );
    } catch (error) {
      // Só o tipo do erro vai para o log: a mensagem de uma plataforma poderia citar o token.
      this.logger.warn(`Falha ao listar repositórios da conexão ${id}: ${(error as Error).name}.`);
      const reason = error instanceof ProviderError ? error.reason : 'unavailable';
      throw new AppError('CONFLICT', PROVIDER_REASON_MESSAGE[reason]);
    }
    if (this.repositoriesCache.size >= CACHE_MAX) this.repositoriesCache.clear();
    this.repositoriesCache.set(id, {
      fingerprint,
      expiresAt: Date.now() + REPOSITORIES_TTL_MS,
      value,
    });
    return value;
  }

  /**
   * O adaptador de código de uma conexão e a credencial já aberta, para leituras em segundo
   * plano (sem quem as pediu na tela). Sempre pela equipe dona. Quem chama não repassa o token.
   */
  async openCodeProvider(
    teamId: string,
    id: string,
  ): Promise<{ adapter: CodeProvider; connection: ProviderConnection }> {
    assertId(id);
    const row = await this.prisma.connection.findFirst({
      where: { id, teamId, kind: 'code' },
      select: { provider: true, baseUrl: true, credentialCipher: true },
    });
    if (!row) throw connectionNotFound();
    const adapter = this.providers.get(row.provider, 'code')?.adapter;
    if (!isCodeProvider(adapter)) {
      throw new AppError('CONFLICT', 'Esta plataforma ainda não tem leitura disponível.');
    }
    const token = this.openToken(row.credentialCipher, id);
    return { adapter, connection: { baseUrl: row.baseUrl, token } };
  }

  /**
   * O adaptador de tarefas de uma conexão e a credencial já aberta, como `openCodeProvider`. Sem
   * busca e leitura de tickets na plataforma: `CONFLICT`.
   */
  async openTrackerProvider(
    teamId: string,
    id: string,
  ): Promise<{ adapter: TrackerProvider; connection: ProviderConnection }> {
    assertId(id);
    const row = await this.prisma.connection.findFirst({
      where: { id, teamId, kind: 'tracker' },
      select: { provider: true, baseUrl: true, credentialCipher: true },
    });
    if (!row) throw connectionNotFound();
    const adapter = this.providers.get(row.provider, 'tracker')?.adapter;
    if (!isTrackerProvider(adapter)) {
      throw new AppError('CONFLICT', 'Esta plataforma ainda não tem busca de tickets.');
    }
    const token = this.openToken(row.credentialCipher, id);
    return { adapter, connection: { baseUrl: row.baseUrl, token } };
  }

  private async findOwned(teamId: string, id: string): Promise<Row> {
    const row = await this.prisma.connection.findFirst({
      where: { id, teamId },
      select: VIEW_FIELDS,
    });
    if (!row) throw connectionNotFound();
    return row;
  }

  private findProvider(id: string, kind: ConnectionCreate['kind']): ProviderEntry {
    const entry = this.providers.get(id, kind);
    if (!entry) {
      const message = 'Esta plataforma não é suportada para o tipo escolhido.';
      throw new AppError('VALIDATION', message, { provider: message });
    }
    return entry;
  }

  private checkBaseUrlShape(entry: ProviderEntry, baseUrl: string | null): void {
    const { acceptsBaseUrl, requiresBaseUrl } = entry.meta;
    if (baseUrl && !acceptsBaseUrl) {
      const message = 'Esta plataforma não aceita endereço próprio.';
      throw new AppError('VALIDATION', message, { baseUrl: message });
    }
    if (!baseUrl && requiresBaseUrl) {
      const message = 'Informe o endereço base desta plataforma.';
      throw new AppError('VALIDATION', message, { baseUrl: message });
    }
  }

  private async checkBaseUrl(entry: ProviderEntry, baseUrl: string | null): Promise<void> {
    this.checkBaseUrlShape(entry, baseUrl);
    if (baseUrl) await this.assertSafe(baseUrl);
  }

  private assertSafe(baseUrl: string): Promise<void> {
    return assertSafeBaseUrl(baseUrl, {
      allowPrivate: this.env.ALLOW_PRIVATE_BASE_URLS,
      resolve: this.resolve,
    });
  }

  // Toda escrita é uma transação com a equipe travada: o limite, o nome e o papel de quem age
  // valem juntos com a gravação.
  private async write<T>(
    actor: Actor,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockTeam(tx, actor.teamId);
        await assertStillAdmin(tx, actor);
        return work(tx);
      });
    } catch (error) {
      // O índice único `(team_id, lower(name))` decide, inclusive entre duas escritas ao mesmo
      // tempo.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('CONFLICT', NAME_TAKEN, { name: NAME_TAKEN });
      }
      throw error;
    }
  }

  private toView(row: Row): ConnectionView {
    return {
      id: row.id,
      kind: row.kind,
      provider: row.provider,
      providerName: this.providers.get(row.provider)?.meta.displayName ?? row.provider,
      name: row.name,
      baseUrl: row.baseUrl,
      state: row.state,
      lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
    };
  }
}

// Os nomes dos projetos são da própria equipe de quem pediu.
function inUse(projectNames: string[]): AppError {
  const who =
    projectNames.length === 0
      ? 'por um projeto'
      : `por ${projectNames.length} ${projectNames.length === 1 ? 'projeto' : 'projetos'} (${projectNames.join(', ')})`;
  return new AppError(
    'CONFLICT',
    `Esta conexão está em uso ${who}. Escolha outra conexão neles, ou tire esta, antes de remover.`,
  );
}

function connectionNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Conexão não encontrada.');
}

// O id vem da URL. O que não é um UUID nem chega ao banco (viraria erro 500).
function assertId(id: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw connectionNotFound();
  }
}
