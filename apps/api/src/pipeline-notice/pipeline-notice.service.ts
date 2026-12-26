import {
  type DeployObservation,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type IngestTokenState,
  OBSERVATIONS_MAX_PAGE,
  OBSERVATIONS_PAGE_SIZE,
  type ObservationPage,
  type PipelineNoticeView,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { buildPipelineSnippets } from '../adapters/pipeline-snippets';
import { ProviderRegistry } from '../adapters/registry';
import { DeployReaderService } from '../deploy-reader/deploy-reader.service';
import { assertStillAdmin } from '../auth/assert-still-admin';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { ENV, type Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { REPOSITORY_FIELDS, toRepository } from './ingest-repositories.service';
import { generateIngestToken } from './ingest-token';

export const INGEST_PATH = '/ingest/deploys';

const TOKEN_FIELDS = {
  prefix: true,
  createdAt: true,
  lastUsedAt: true,
} satisfies Prisma.IngestTokenSelect;

const OBSERVATION_FIELDS = {
  id: true,
  receivedAt: true,
  deployedAt: true,
  environmentName: true,
  serviceName: true,
  branch: true,
  commit: true,
  environmentId: true,
  serviceId: true,
  source: true,
} satisfies Prisma.DeployObservationSelect;

type TokenRow = Prisma.IngestTokenGetPayload<{ select: typeof TOKEN_FIELDS }>;
type ObservationRow = Prisma.DeployObservationGetPayload<{ select: typeof OBSERVATION_FIELDS }>;

/** O que a API sabe do endereço pelo qual foi chamada, para montar o endereço do aviso. */
export interface RequestOrigin {
  protocol: string;
  host: string | undefined;
}

// Toda consulta daqui recebe a equipe de quem chama e o projeto já conferido como dela. O log
// traz só ids: nunca o token.
@Injectable()
export class PipelineNoticeService {
  private readonly logger = new Logger(PipelineNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly reader: DeployReaderService,
    private readonly registry: ProviderRegistry,
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** O estado do token, a leitura do código e os trechos do projeto. Qualquer membro vê. */
  async get(teamId: string, slug: string, origin: RequestOrigin): Promise<PipelineNoticeView> {
    const project = await this.projects.findOwned(teamId, slug);
    const [token, reading, repositories] = await Promise.all([
      this.prisma.ingestToken.findFirst({
        where: { projectId: project.id, teamId },
        select: TOKEN_FIELDS,
      }),
      this.reader.view(teamId, project.id),
      this.prisma.ingestRepository.findMany({
        where: { projectId: project.id, teamId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: REPOSITORY_FIELDS,
      }),
    ]);
    const base = this.base(origin);
    const endpoint = base + INGEST_PATH;
    // A identidade do job precisa de uma audiência: o endereço público da API. Sem ele (só em
    // desenvolvimento) ou sem plataforma que a verifique, a seção fica indisponível e o trecho
    // sem segredo não aparece.
    const providers = this.registry.identityVerifiers();
    const available = !!this.env.PUBLIC_API_URL && providers.length > 0;
    return {
      token: toState(token),
      endpoint,
      reading,
      snippets: buildPipelineSnippets(
        endpoint,
        base,
        available ? { projectId: project.id } : undefined,
      ),
      identity: {
        available,
        projectId: project.id,
        providers: available ? providers.map(({ id, label }) => ({ id, label })) : [],
        repositories: available ? repositories.map((row) => toRepository(row, this.registry)) : [],
      },
    };
  }

  /**
   * Uma página dos deploys do projeto, do mais novo ao mais antigo. Qualquer membro vê. Pedida
   * além do fim (a limpeza das mais antigas encolheu o total), vem a última, com o número dela.
   */
  async observations(teamId: string, slug: string, requested: number): Promise<ObservationPage> {
    const project = await this.projects.findOwned(teamId, slug);
    const where = { projectId: project.id, teamId };
    const total = await this.prisma.deployObservation.count({ where });
    // O teto cobre uma sobra passageira: dois avisos ao mesmo tempo podem passar do limite até o
    // próximo, e uma página acima dele seria recusada ao ser pedida.
    const pages = Math.min(
      Math.max(1, Math.ceil(total / OBSERVATIONS_PAGE_SIZE)),
      OBSERVATIONS_MAX_PAGE,
    );
    const page = Math.min(requested, pages);
    const rows = await this.prisma.deployObservation.findMany({
      where,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * OBSERVATIONS_PAGE_SIZE,
      take: OBSERVATIONS_PAGE_SIZE,
      select: OBSERVATION_FIELDS,
    });
    return {
      items: rows.map(toObservation),
      page,
      pageSize: OBSERVATIONS_PAGE_SIZE,
      total,
      pages,
    };
  }

  /**
   * Gera o token do projeto. Com `replace`, troca o anterior, que deixa de valer na hora; sem
   * ele, recusa se já existe um (STATE_CHANGED), para a tela desatualizada de um admin não
   * trocar o token que outro acabou de gerar. O valor sai só aqui: o banco guarda o hash.
   */
  async generate(
    actor: Actor,
    slug: string,
    { replace }: GenerateIngestToken,
  ): Promise<IngestTokenCreated> {
    const project = await this.projects.findOwned(actor.teamId, slug);
    const fresh = generateIngestToken();
    const now = this.clock.now();

    const row = await this.prisma.$transaction(async (tx) => {
      // Trava o projeto: duas trocas ao mesmo tempo passam uma de cada vez, e arquivá-lo no
      // meio do caminho vira "não encontrado". O papel de quem age é conferido com a trava.
      await lockProject(tx, actor.teamId, project.id);
      await assertStillAdmin(tx, actor);
      if (!replace) {
        const existing = await tx.ingestToken.findUnique({
          where: { projectId: project.id },
          select: { id: true },
        });
        if (existing) {
          throw new AppError(
            'STATE_CHANGED',
            'Outro administrador já gerou o token deste projeto. A tela foi atualizada.',
          );
        }
      }
      return tx.ingestToken.upsert({
        where: { projectId: project.id },
        create: {
          teamId: actor.teamId,
          projectId: project.id,
          tokenHash: fresh.hash,
          prefix: fresh.prefix,
          createdAt: now,
        },
        update: { tokenHash: fresh.hash, prefix: fresh.prefix, createdAt: now, lastUsedAt: null },
        select: TOKEN_FIELDS,
      });
    });
    this.logger.log(`Token de ingestão gerado no projeto ${project.id}.`);
    return { token: fresh.token, state: toState(row) };
  }

  // A base da API, sem o caminho do aviso. `PUBLIC_API_URL` vence; sem ela, o endereço pelo qual a
  // API foi chamada.
  private base({ protocol, host }: RequestOrigin): string {
    return this.env.PUBLIC_API_URL ?? `${protocol}://${host ?? 'localhost'}`;
  }
}

function toState(row: TokenRow | null): IngestTokenState {
  if (!row) return { exists: false, prefix: null, createdAt: null, lastUsedAt: null };
  return {
    exists: true,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

function toObservation(row: ObservationRow): DeployObservation {
  return {
    id: row.id,
    receivedAt: row.receivedAt.toISOString(),
    deployedAt: row.deployedAt.toISOString(),
    environment: row.environmentName,
    service: row.serviceName,
    branch: row.branch,
    commit: row.commit,
    environmentMatched: row.environmentId !== null,
    serviceMatched: row.serviceId !== null,
    // `Origin` tem mais valores (manual, tracker): só estes dois chegam a observações.
    source: row.source === 'code' ? 'code' : 'pipeline',
  };
}
