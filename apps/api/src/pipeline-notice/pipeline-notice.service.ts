import {
  type DeployObservation,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type IngestTokenState,
  OBSERVATIONS_SHOWN,
  type PipelineNoticeView,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { buildPipelineSnippets } from '../adapters/pipeline-snippets';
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
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** O estado do token, os últimos avisos e os trechos do projeto. Qualquer membro vê. */
  async get(teamId: string, slug: string, origin: RequestOrigin): Promise<PipelineNoticeView> {
    const project = await this.projects.findOwned(teamId, slug);
    const [token, observations, reading] = await Promise.all([
      this.prisma.ingestToken.findFirst({
        where: { projectId: project.id, teamId },
        select: TOKEN_FIELDS,
      }),
      this.prisma.deployObservation.findMany({
        where: { projectId: project.id, teamId },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        take: OBSERVATIONS_SHOWN,
        select: OBSERVATION_FIELDS,
      }),
      this.reader.view(teamId, project.id),
    ]);
    const base = this.base(origin);
    const endpoint = base + INGEST_PATH;
    return {
      token: toState(token),
      endpoint,
      observations: observations.map(toObservation),
      reading,
      snippets: buildPipelineSnippets(endpoint, base),
      // Provisório: a tarefa A5 monta a identidade de verdade.
      identity: { available: false, projectId: project.id, providers: [], repositories: [] },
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
