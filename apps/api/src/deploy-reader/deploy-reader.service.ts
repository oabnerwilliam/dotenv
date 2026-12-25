import { createHash } from 'node:crypto';
import { type DeployReading, type DeployReadingReason, SAME_DEPLOY_WINDOW_MS } from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { type DeploymentInfo, ProviderError } from '../adapters/types';
import { CLOCK, type Clock } from '../common/clock';
import { ENV, type Env } from '../config/env';
import { ConnectionsService } from '../connections/connections.service';
import { lockProject } from '../common/lock-project';
import { OBSERVATION_FIELDS, ObservationApplier } from '../pipeline-notice/observation-applier';
import {
  environmentCandidates,
  onlyMatch,
  pruneObservations,
} from '../pipeline-notice/observations';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { TicketSyncService } from '../tickets/ticket-sync.service';
import { withDeadline } from './with-deadline';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
// Na primeira leitura de um serviço, só os deploys da última semana: o histórico inteiro de um
// repositório antigo não é o que a tela quer mostrar.
const FIRST_READ_WINDOW_MS = 7 * 24 * HOUR_MS;
// Nas leituras seguintes, volta uma hora antes da última que deu certo: um deploy que ainda estava
// em andamento naquela hora é visto de novo quando termina (as repetidas são ignoradas).
const OVERLAP_MS = HOUR_MS;
// Quanto a reserva de um serviço dura: se a instância cair no meio da leitura, outra assume depois.
const CLAIM_MS = 5 * MINUTE_MS;
// "Atualizar agora" não consulta de novo um serviço lido há menos que isto.
const MIN_GAP_MS = 30_000;
const READ_TIMEOUT_MS = 90_000;
// Quantos serviços uma rodada do agendador lê.
export const READ_BATCH = 10;
// "Atualizar agora" lê este tanto de serviços ao mesmo tempo.
const REFRESH_CONCURRENCY = 3;

const REASONS: readonly DeployReadingReason[] = [
  'invalid_credential',
  'no_access',
  'rate_limited',
  'unavailable',
];

interface ServiceToRead {
  id: string;
  name: string;
  projectId: string;
  repositoryExternalId: string | null;
  deploysSyncedAt: Date | null;
  project: { teamId: string; codeConnectionId: string | null };
}

const SERVICE_FIELDS = {
  id: true,
  name: true,
  projectId: true,
  repositoryExternalId: true,
  deploysSyncedAt: true,
  project: { select: { teamId: true, codeConnectionId: true } },
} as const;

// Lê, de tempos em tempos, os deploys que a plataforma de código registrou para cada serviço e os
// guarda como observações (a mesma estrutura do aviso do pipeline), aplicadas aos ambientes pelo
// `ObservationApplier` (só branch e data dos serviços; nunca uso, reserva ou bloqueio). O log traz
// só ids e o tipo do erro: a mensagem de uma plataforma poderia citar o token.
@Injectable()
export class DeployReaderService {
  private readonly logger = new Logger(DeployReaderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ConnectionsService,
    private readonly providers: ProviderRegistry,
    private readonly projects: ProjectsService,
    private readonly applier: ObservationApplier,
    private readonly tickets: TicketSyncService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** O estado da leitura de um projeto, serviço a serviço. */
  async view(teamId: string, projectId: string): Promise<DeployReading> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, teamId },
      select: { codeConnection: { select: { provider: true } } },
    });
    const provider = project?.codeConnection?.provider;
    const available = !!provider && this.providers.readableCodeProviderIds().includes(provider);
    if (!available) return { available: false, services: [] };

    const services = await this.prisma.service.findMany({
      where: { projectId, repositoryExternalId: { not: null } },
      orderBy: { order: 'asc' },
      select: {
        id: true,
        name: true,
        repositoryExternalId: true,
        deploysTriedAt: true,
        deploysError: true,
      },
    });
    return {
      available: true,
      services: services.map((service) => ({
        serviceId: service.id,
        name: service.name,
        repository: service.repositoryExternalId ?? '',
        status: !service.deploysTriedAt ? 'pending' : service.deploysError ? 'error' : 'ok',
        reason: asReason(service.deploysError),
        readAt: service.deploysTriedAt?.toISOString() ?? null,
      })),
    };
  }

  /** Uma rodada do agendador: lê os serviços que já passaram do intervalo. Devolve quantos leu. */
  async readDue(): Promise<number> {
    const now = this.clock.now();
    const dueBefore = new Date(now.getTime() - this.env.CODE_SYNC_INTERVAL_SECONDS * 1000);
    const due = await this.prisma.service.findMany({
      where: {
        ...this.readable(now),
        OR: [{ deploysTriedAt: null }, { deploysTriedAt: { lt: dueBefore } }],
      },
      orderBy: { deploysTriedAt: { sort: 'asc', nulls: 'first' } },
      take: READ_BATCH,
      select: SERVICE_FIELDS,
    });
    let read = 0;
    for (const service of due) {
      if (await this.readOne(service)) read += 1;
    }
    return read;
  }

  /** "Atualizar agora": lê já os serviços do projeto (admin; a rota confere). */
  async refresh(teamId: string, slug: string): Promise<DeployReading> {
    const project = await this.projects.findOwned(teamId, slug);
    const now = this.clock.now();
    const services = await this.prisma.service.findMany({
      where: {
        ...this.readable(now),
        projectId: project.id,
        OR: [
          { deploysTriedAt: null },
          { deploysTriedAt: { lt: new Date(now.getTime() - MIN_GAP_MS) } },
        ],
      },
      select: SERVICE_FIELDS,
    });
    // Em levas: um projeto com muitos serviços não dispara tudo de uma vez contra um token só.
    for (let from = 0; from < services.length; from += REFRESH_CONCURRENCY) {
      await Promise.all(
        services.slice(from, from + REFRESH_CONCURRENCY).map((service) => this.readOne(service)),
      );
    }
    return this.view(teamId, project.id);
  }

  /** Se alguma instância está lendo agora um serviço do projeto. */
  async isBeingRead(projectId: string): Promise<boolean> {
    const claimed = await this.prisma.service.count({
      where: { projectId, deploysClaimUntil: { gte: this.clock.now() } },
    });
    return claimed > 0;
  }

  // Serviços que têm repositório, num projeto ativo com conexão de código de plataforma com
  // leitura, e que nenhuma instância está lendo agora.
  private readable(now: Date) {
    return {
      repositoryExternalId: { not: null },
      project: {
        archivedAt: null,
        codeConnection: { provider: { in: this.providers.readableCodeProviderIds() } },
      },
      AND: [{ OR: [{ deploysClaimUntil: null }, { deploysClaimUntil: { lt: now } }] }],
    };
  }

  // Reserva o serviço (uma instância por vez, garantido pelo banco) e o lê. `false` se outra
  // instância o reservou antes. A reserva e sua conferência usam a hora do banco (`now()`), a
  // mesma para todas as instâncias: relógios diferentes entre elas não enfraquecem a exclusão.
  // (`readable`, acima, só escolhe candidatos com o relógio da instância; quem decide é esta
  // reserva. Relógio adiantado: a instância tenta um serviço ainda reservado e o banco recusa, só
  // uma consulta a mais. Atrasado: ela pula uma reserva já vencida até o relógio alcançar, no
  // máximo o desvio, sempre dentro dos 5 minutos da reserva.) O `date_trunc` deixa a data em milissegundos, como o `Date` do JavaScript, para a
  // liberação abaixo, por igualdade, achar a mesma reserva.
  private async readOne(service: ServiceToRead): Promise<boolean> {
    const now = this.clock.now();
    // Template do `$queryRaw`: os valores vão como parâmetros, nunca colados no SQL.
    const claimed = await this.prisma.$queryRaw<{ claim: Date }[]>`
      UPDATE "services"
      SET "deploys_claim_until" = date_trunc('milliseconds', now() + make_interval(secs => ${CLAIM_MS / 1000}))
      WHERE "id" = ${service.id}::uuid
        AND ("deploys_claim_until" IS NULL OR "deploys_claim_until" < now())
      RETURNING "deploys_claim_until" AS "claim"`;
    if (claimed.length === 0) return false;
    const claim = claimed[0]!.claim;

    let error: DeployReadingReason | null = null;
    try {
      await this.read(service, now);
    } catch (caught) {
      error = caught instanceof ProviderError ? toReason(caught.reason) : 'unavailable';
      this.logger.warn(
        `Falha ao ler os deploys do serviço ${service.id}: ${(caught as Error).name}.`,
      );
    }
    // Sempre libera a reserva e registra a tentativa; só uma leitura que deu certo avança o ponto
    // de onde a próxima continua.
    // Só grava se a reserva ainda é desta leitura e o repositório continua o mesmo: se alguém
    // trocou o repositório no meio (o estado foi zerado), este resultado não vale para o novo.
    const saved = await this.prisma.service.updateMany({
      where: {
        id: service.id,
        deploysClaimUntil: claim,
        repositoryExternalId: service.repositoryExternalId,
      },
      data: {
        deploysTriedAt: now,
        deploysError: error,
        deploysClaimUntil: null,
        ...(error ? {} : { deploysSyncedAt: now }),
      },
    });
    // Repositório trocado: só solta a reserva, para o novo ser lido na próxima rodada.
    if (saved.count === 0) {
      await this.prisma.service.updateMany({
        where: { id: service.id, deploysClaimUntil: claim },
        data: { deploysClaimUntil: null },
      });
    }
    return true;
  }

  private async read(service: ServiceToRead, now: Date): Promise<void> {
    const { teamId, codeConnectionId } = service.project;
    const repository = service.repositoryExternalId;
    if (!codeConnectionId || !repository) return;

    const floor = now.getTime() - FIRST_READ_WINDOW_MS;
    const since = new Date(
      Math.max(floor, service.deploysSyncedAt ? service.deploysSyncedAt.getTime() - OVERLAP_MS : 0),
    );
    const { adapter, connection } = await this.connections.openCodeProvider(
      teamId,
      codeConnectionId,
    );
    const deployments = await withDeadline(
      (signal) => adapter.listDeployments(connection, repository, since, signal),
      READ_TIMEOUT_MS,
    );
    if (deployments.length === 0) return;
    await this.save(service, teamId, deployments, now);
  }

  private async save(
    service: ServiceToRead,
    teamId: string,
    deployments: DeploymentInfo[],
    now: Date,
  ): Promise<void> {
    const { projectId } = service;

    const filled = await this.prisma.$transaction(async (tx) => {
      // Com o projeto travado, um aviso do mesmo deploy não chega entre a conferência abaixo e a
      // gravação (ele também trava): vale uma observação só, e um evento só.
      await lockProject(tx, teamId, projectId);
      const candidates = await environmentCandidates(tx, projectId);
      // O aviso do pipeline é explícito e vale mais: se ele já contou o mesmo deploy (mesmo
      // ambiente e commit neste serviço, com horas a até `SAME_DEPLOY_WINDOW_MS` uma da outra), a
      // leitura não repete. Sem olhar a hora, um redeploy do mesmo commit, feito depois por um
      // caminho sem aviso, seria tomado por um deploy já contado e perdido para sempre: a decisão
      // de "deploy novo" mora em `aplicarObservacao`, e este filtro roda antes dela.
      // O aviso pode trazer o commit abreviado (7 a 64 caracteres); a plataforma devolve o inteiro.
      const told = await tx.deployObservation.findMany({
        where: { projectId, serviceId: service.id, source: 'pipeline', commit: { not: null } },
        select: { commit: true, environmentName: true, deployedAt: true },
      });
      const isTold = (deployment: DeploymentInfo) =>
        told.some(
          (row) =>
            !!row.commit &&
            deployment.commit.startsWith(row.commit) &&
            row.environmentName.toLowerCase() === deployment.environment.toLowerCase() &&
            Math.abs(Date.parse(deployment.deployedAt) - row.deployedAt.getTime()) <=
              SAME_DEPLOY_WINDOW_MS,
        );

      const data = deployments
        .filter((deployment) => !isTold(deployment))
        .map((deployment) => ({
          teamId,
          projectId,
          environmentId: onlyMatch(deployment.environment, candidates),
          serviceId: service.id,
          environmentName: deployment.environment,
          serviceName: service.name,
          branch: deployment.branch,
          commit: deployment.commit,
          deployedAt: new Date(deployment.deployedAt),
          receivedAt: now,
          source: 'code' as const,
          dedupeKey: dedupeKeyOf(projectId, service.id, deployment.externalId),
        }));
      if (data.length === 0) return [];

      // `skipDuplicates` vira `ON CONFLICT DO NOTHING`: ler o mesmo deploy de novo não grava nada,
      // e só o que foi gravado agora volta para ser aplicado.
      const inserted = await tx.deployObservation.createManyAndReturn({
        data,
        skipDuplicates: true,
        select: OBSERVATION_FIELDS,
      });
      await pruneObservations(tx, projectId, 'code');
      return this.applier.apply(tx, projectId, inserted, now);
    });
    // Título e status dos tickets preenchidos, sem segurar a leitura (`readFilled` nunca lança).
    void this.tickets.readFilled(teamId, projectId, filled);
  }
}

function asReason(value: string | null): DeployReadingReason | null {
  return REASONS.find((reason) => reason === value) ?? null;
}

// `ok` não é uma recusa: se o adaptador o lançasse, seria um defeito dele.
function toReason(reason: ProviderError['reason']): DeployReadingReason {
  return reason === 'ok' ? 'unavailable' : reason;
}

function dedupeKeyOf(projectId: string, serviceId: string, externalId: string): string {
  return createHash('sha256')
    .update(['code', projectId, serviceId, externalId].join('\u0000'))
    .digest('hex');
}
