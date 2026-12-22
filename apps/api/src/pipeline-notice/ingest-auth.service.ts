import { INGEST_REPOSITORIES_MAX } from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { decodeJwt } from 'jose';
import { z } from 'zod';
import { ProviderRegistry } from '../adapters/registry';
import type { PipelineIdentity } from '../adapters/types';
import { AppError } from '../common/app-error';
import { ENV, type Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hashIngestToken, readCredential } from './ingest-token';

// Uma resposta só para todo problema com a credencial (ausente, malformada, desconhecida, de
// projeto arquivado, de repositório não autorizado): dizer qual foi ajudaria quem está tentando.
export const unauthorized = () => new AppError('UNAUTHENTICATED', 'Token de ingestão inválido.');

const projectIdSchema = z.guid();

/**
 * Quem está avisando, já conferido: a equipe e o projeto dos quais o aviso vale. `touch` roda na
 * transação que grava o aviso e reconfere a credencial lá dentro: devolve `false` se ela deixou de
 * valer desde a conferência (o token foi trocado, o repositório foi removido), e o aviso é recusado.
 */
export interface IngestCaller {
  teamId: string;
  projectId: string;
  touch(tx: Prisma.TransactionClient, now: Date): Promise<boolean>;
}

// Autentica quem chama `POST /ingest/deploys`: pelo token do projeto ou pela identidade do job
// (JWT assinado pela plataforma de pipeline). O log traz só ids: nunca a credencial.
@Injectable()
export class IngestAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistry,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async authenticate(
    authorization: string | undefined,
    projectId: string | undefined,
  ): Promise<IngestCaller> {
    const credential = readCredential(authorization);
    if (!credential) throw unauthorized();
    return credential.kind === 'token'
      ? this.byToken(credential.value)
      : this.byIdentity(credential.value, projectId);
  }

  // A busca é pelo hash (índice único): nenhum segredo é comparado em código. O cabeçalho do
  // projeto é ignorado: o token já é de um projeto só.
  private async byToken(token: string): Promise<IngestCaller> {
    const tokenHash = hashIngestToken(token);
    const owner = await this.prisma.ingestToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        teamId: true,
        projectId: true,
        project: { select: { archivedAt: true } },
      },
    });
    if (!owner || owner.project.archivedAt) throw unauthorized();
    return {
      teamId: owner.teamId,
      projectId: owner.projectId,
      // Se o token foi trocado desde a conferência, nenhuma linha tem mais este hash. Sem isto, o
      // token antigo ainda gravaria e o "usado" iria para o token novo.
      touch: async (tx, now) => {
        const { count } = await tx.ingestToken.updateMany({
          where: { id: owner.id, tokenHash },
          data: { lastUsedAt: now },
        });
        return count > 0;
      },
    };
  }

  // Dois caminhos, conforme o aviso cite ou não o projeto (ADR 0014 e ADR 0015). O JWT só diz o
  // repositório; o resto vem do cadastro.
  private async byIdentity(jwt: string, projectId: string | undefined): Promise<IngestCaller> {
    // O cabeçalho ausente é o caminho sem projeto. Presente, tem de ser um UUID: vazio ou malformado
    // nunca cai no caminho sem projeto, para um erro de configuração não virar outra coisa.
    const cited = projectId === undefined ? undefined : projectIdSchema.safeParse(projectId);
    // A audiência é o endereço público desta instalação: um JWT pedido para outro .env não vale
    // aqui. Nunca vem do cabeçalho `Host`, que quem chama controla.
    const audience = this.env.PUBLIC_API_URL;
    if ((cited && !cited.success) || !audience) throw unauthorized();

    // O `iss` é lido sem verificar, só para escolher o verificador; quem confere é ele.
    const verifier = this.registry
      .identityVerifiers()
      .find((entry) => entry.verifier.issuer === unverifiedIssuer(jwt))?.verifier;
    if (!verifier) throw unauthorized();

    // Erro de rede ao buscar as chaves propaga (500): a action tenta de novo.
    const identity = await verifier.verify(jwt, audience);
    if (!identity) throw unauthorized();

    return cited?.success
      ? this.inProject(identity, cited.data)
      : this.confirmedElsewhere(identity);
  }

  // Com o projeto citado: só valem os repositórios cadastrados nele, que o workflow escolheu. Assim
  // o cadastro de outra equipe nunca captura os avisos de quem usa o mesmo repositório.
  private async inProject(identity: PipelineIdentity, projectId: string): Promise<IngestCaller> {
    const found = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { teamId: true, archivedAt: true },
    });
    if (!found || found.archivedAt) throw unauthorized();

    // Antes do primeiro aviso vale o nome; depois, só o número do repositório (e do dono).
    const repository = await this.prisma.ingestRepository.findFirst({
      where: {
        projectId,
        provider: identity.provider,
        OR: [
          { externalId: identity.repositoryId, ownerId: identity.ownerId },
          { externalId: null, nameKey: identity.repository.toLowerCase() },
        ],
      },
      // Se o nome de um cadastro novo coincide com o de um já confirmado (repositório renomeado),
      // o casamento pelo número vence: `nulls: 'last'` põe o confirmado na frente.
      orderBy: { externalId: { sort: 'asc', nulls: 'last' } },
      select: { id: true },
    });
    if (!repository) throw unauthorized();

    return this.repositoryCaller(found.teamId, projectId, repository.id, identity);
  }

  // Sem o projeto citado: só valem repositórios JÁ confirmados pelo número (o primeiro aviso, com o
  // projeto, os confirma), em projetos ativos, e só se exatamente um projeto o tem. Cadastro só por
  // nome nunca conta aqui: qualquer admin pode cadastrar o nome de um repositório alheio, e o
  // primeiro aviso verdadeiro o "confirmaria" e passaria a mandar os avisos para o projeto dele.
  // Zero ou mais de um projeto dá a mesma recusa de sempre, sem dizer qual.
  private async confirmedElsewhere(identity: PipelineIdentity): Promise<IngestCaller> {
    const matches = await this.prisma.ingestRepository.findMany({
      where: {
        provider: identity.provider,
        externalId: identity.repositoryId,
        ownerId: identity.ownerId,
        project: { archivedAt: null },
      },
      select: { id: true, teamId: true, projectId: true },
      // Cada projeto tem no máximo INGEST_REPOSITORIES_MAX cadastros, então uma janela de um a mais
      // sempre traz uma linha de um segundo projeto, se houver. A deduplicação é aqui, no código: o
      // `distinct` do Prisma é feito em memória e não combina bem com `take`, e errar aqui
      // aceitaria um repositório que está em dois projetos.
      take: INGEST_REPOSITORIES_MAX + 1,
    });
    const [only] = matches;
    if (!only || matches.some((row) => row.projectId !== only.projectId)) throw unauthorized();

    return this.repositoryCaller(only.teamId, only.projectId, only.id, identity);
  }

  private repositoryCaller(
    teamId: string,
    projectId: string,
    repositoryRowId: string,
    identity: PipelineIdentity,
  ): IngestCaller {
    return {
      teamId,
      projectId,
      touch: async (tx, now) => {
        // O primeiro aviso válido grava os números; um repositório que já os tem não é tocado.
        await tx.ingestRepository.updateMany({
          where: { id: repositoryRowId, externalId: null },
          data: { externalId: identity.repositoryId, ownerId: identity.ownerId },
        });
        // Sem linha: o repositório foi removido, ou outro aviso o confirmou com outro número.
        const { count } = await tx.ingestRepository.updateMany({
          where: { id: repositoryRowId, externalId: identity.repositoryId },
          data: { lastUsedAt: now },
        });
        return count > 0;
      },
    };
  }
}

function unverifiedIssuer(jwt: string): string | undefined {
  try {
    return decodeJwt(jwt).iss;
  } catch {
    return undefined;
  }
}
