import { aplicarObservacao, deployDuringReservation, type DeploySource } from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { EventsService } from '../events/events.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ticketFromBranches } from './branch-ticket';
import { toDeployState } from './deploy-state';
import { forgetFeatureBranches, releasedColumns } from './release-columns';

export interface ExpirationScope {
  /** O projeto já conferido como sendo da equipe de quem age. */
  projectId: string;
  /** Só este ambiente; sem ele, todos os ativos do projeto. */
  environmentId?: string;
}

/** Um deploy da rodada que está sendo aplicada, ainda não gravado nos serviços. */
export interface IncomingDeploy {
  environmentId: string;
  serviceId: string;
  branch: string;
  commit: string | null;
  deployedAt: Date;
  source: DeploySource;
}

// Não há tarefa agendada: quem lê ou altera um ambiente, ou aplica um deploy, chama a expiração
// antes, e a reserva vencida é encerrada ali, com o evento datado no vencimento (spec §7,
// "Expiração"). O ambiente volta a livre, a não ser que um deploy feito durante a reserva esteja
// sem resposta: aí ele fica "em uso", com os dados (fase 2, história 25).
@Injectable()
export class ExpirationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly providers: ProviderRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Encerra as reservas vencidas, uma transação para cada, com o projeto travado. Barato quando não
   * há nenhuma: é uma só consulta, sem trava. Chamar fora de uma transação (leituras, ou antes de
   * uma ação).
   */
  async expireDue(scope: ExpirationScope): Promise<void> {
    for (const due of await this.findDue(this.prisma, scope)) {
      await this.prisma.$transaction(async (tx) => {
        const { projectId, project } = due.environment;
        await lockProject(tx, project.teamId, projectId);
        await this.expire(tx, due);
      });
    }
  }

  /**
   * O mesmo, dentro da transação de quem chama, que já travou o projeto: uma ação confere o
   * ambiente de novo antes de decidir, porque a reserva pode ter vencido desde a leitura, e um
   * deploy não marca "em uso" um ambiente que a expiração apagaria depois.
   *
   * Quem aplica deploys chama antes de gravá-los nos serviços e passa a rodada em `incoming`, na
   * ordem em que aconteceram. Cada serviço guarda só o último deploy: um de depois do prazo não pode
   * apagar o que foi feito durante a reserva antes de o vencimento olhar.
   */
  async expireDueIn(
    tx: Prisma.TransactionClient,
    scope: ExpirationScope,
    incoming: readonly IncomingDeploy[] = [],
  ): Promise<void> {
    for (const due of await this.findDue(tx, scope)) await this.expire(tx, due, incoming);
  }

  private findDue(client: Prisma.TransactionClient | PrismaService, scope: ExpirationScope) {
    return client.reservation.findMany({
      where: {
        endedAt: null,
        // `lte`: no instante do vencimento a reserva já não vale (como em `calcularStatus`).
        expiresAt: { lte: this.clock.now() },
        environment: {
          projectId: scope.projectId,
          archivedAt: null,
          ...(scope.environmentId ? { id: scope.environmentId } : {}),
        },
      },
      select: {
        id: true,
        environmentId: true,
        expiresAt: true,
        user: { select: { id: true, name: true } },
        environment: { select: { projectId: true, project: { select: { teamId: true } } } },
      },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
    });
  }

  private async expire(
    tx: Prisma.TransactionClient,
    due: Awaited<ReturnType<ExpirationService['findDue']>>[number],
    incoming: readonly IncomingDeploy[] = [],
  ): Promise<void> {
    const expiresAt = due.expiresAt;
    if (!expiresAt) return;

    // Só quem de fato encerra a reserva segue adiante: uma chamada concorrente, que esperou a
    // linha, encontra `endedAt` preenchido e não atualiza nada. O início e a dispensa são lidos
    // aqui, e não em `findDue`: um "Foi engano" pode ter sido gravado enquanto se esperava a trava.
    const [ended] = await tx.reservation.updateManyAndReturn({
      where: { id: due.id, endedAt: null, expiresAt: { lte: this.clock.now() } },
      data: { endedAt: expiresAt, endReason: 'expired' },
      select: { createdAt: true, deployNoticeDismissedAt: true },
    });
    if (!ended) return;

    const { projectId } = due.environment;
    const ticketKey = await this.settle(
      tx,
      projectId,
      due.environmentId,
      { reservedAt: ended.createdAt, dismissedAt: ended.deployNoticeDismissedAt, expiresAt },
      incoming.filter(
        (deploy) => deploy.environmentId === due.environmentId && deploy.deployedAt < expiresAt,
      ),
    );
    await this.events.record(tx, {
      projectId,
      environmentId: due.environmentId,
      actorId: null,
      data: {
        type: 'expired',
        reservedById: due.user.id,
        reservedByName: due.user.name,
        outcome: ticketKey === undefined ? 'free' : 'in_use',
        ...(ticketKey ? { ticketKey } : {}),
      },
      occurredAt: expiresAt,
      dedupeKey: `expire:${due.id}`,
    });
  }

  // Grava como o ambiente fica sem a reserva. `undefined`: voltou a livre. Senão ficou "em uso", e
  // o valor é o ticket preenchido pelas branches (`null` se nenhum).
  private async settle(
    tx: Prisma.TransactionClient,
    projectId: string,
    environmentId: string,
    window: { reservedAt: Date; dismissedAt: Date | null; expiresAt: Date },
    before: readonly IncomingDeploy[],
  ): Promise<string | null | undefined> {
    const environment = await tx.environment.findUniqueOrThrow({
      where: { id: environmentId },
      select: {
        ticketKey: true,
        ticketTitle: true,
        ticketStatus: true,
        services: true,
        project: {
          select: {
            ticketRegex: true,
            autoFillTicket: true,
            trackerConnection: { select: { provider: true } },
            services: {
              select: { id: true, name: true, baseBranch: true },
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });
    const { project } = environment;
    const rows = new Map(environment.services.map((row) => [row.serviceId, row]));
    // Os serviços como estavam no vencimento: o gravado, mais os deploys da rodada anteriores a ele.
    const services = project.services.map(({ id, name, baseBranch }) => {
      let state = toDeployState(rows.get(id));
      for (const deploy of before) {
        if (deploy.serviceId !== id) continue;
        const observed = { ...deploy, deployedAt: deploy.deployedAt.toISOString() };
        state = aplicarObservacao(state, observed, name).state;
      }
      return { name, baseBranch, branch: state.branch, detected: state.detected };
    });

    const deploy = deployDuringReservation(services, window);
    if (!deploy) {
      await tx.environment.update({
        where: { id: environmentId },
        data: releasedColumns(window.expiresAt),
      });
      await forgetFeatureBranches(tx, environmentId);
      return undefined;
    }

    // Ticket só se o ambiente não tem um e com o "ticket pela branch" ligado (história 26); Dev e QA
    // ficam como estão. O Dev que faltar vem depois, pela consulta periódica: quem lê o board não
    // espera a plataforma.
    const key = project.autoFillTicket
      ? ticketFromBranches(
          {
            key: environment.ticketKey,
            title: environment.ticketTitle,
            status: environment.ticketStatus,
          },
          services,
          project.ticketRegex,
        )
      : null;
    const provider = project.trackerConnection?.provider;
    const followsTracker =
      !!provider && this.providers.readableTrackerProviderIds().includes(provider);
    await tx.environment.update({
      where: { id: environmentId },
      data: {
        usage: 'in_use',
        usageSince: window.expiresAt,
        usageOrigin: deploy.origin,
        version: { increment: 1 },
        ...(key
          ? { ticketKey: key, ticketOrigin: followsTracker ? 'tracker' : deploy.origin }
          : {}),
      },
    });
    // A consulta dos tickets passa a valer já.
    if (key && followsTracker) {
      await tx.project.update({ where: { id: projectId }, data: { ticketsTriedAt: null } });
    }
    return key;
  }
}
