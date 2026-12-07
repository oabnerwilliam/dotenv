import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../common/clock';
import { EventsService } from '../events/events.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { releasedColumns } from './release-columns';

export interface ExpirationScope {
  /** O projeto já conferido como sendo da equipe de quem age. */
  projectId: string;
  /** Só este ambiente; sem ele, todos os ativos do projeto. */
  environmentId?: string;
}

// Não há tarefa agendada: quem lê ou altera um ambiente chama `expireDue` antes, e a reserva
// vencida é encerrada ali, com o evento datado no vencimento (spec §7, "Expiração").
@Injectable()
export class ExpirationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Encerra as reservas vencidas, uma transação para cada. Barato quando não há nenhuma: é uma só
   * consulta, sem trava. Chamar fora de uma transação (leituras, ou antes de uma ação).
   */
  async expireDue(scope: ExpirationScope): Promise<void> {
    for (const due of await this.findDue(this.prisma, scope)) {
      await this.prisma.$transaction((tx) => this.expire(tx, due));
    }
  }

  /**
   * O mesmo, dentro da transação de quem chama: uma ação que já travou o projeto confere o
   * ambiente de novo antes de decidir, porque a reserva pode ter vencido desde a leitura.
   */
  async expireDueIn(tx: Prisma.TransactionClient, scope: ExpirationScope): Promise<void> {
    for (const due of await this.findDue(tx, scope)) await this.expire(tx, due);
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
        environment: { select: { projectId: true } },
      },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
    });
  }

  private async expire(
    tx: Prisma.TransactionClient,
    due: Awaited<ReturnType<ExpirationService['findDue']>>[number],
  ): Promise<void> {
    const expiresAt = due.expiresAt;
    if (!expiresAt) return;

    // Só quem de fato encerra a reserva segue adiante: uma chamada concorrente, que esperou a
    // linha, encontra `endedAt` preenchido e não atualiza nada.
    const { count } = await tx.reservation.updateMany({
      where: { id: due.id, endedAt: null, expiresAt: { lte: this.clock.now() } },
      data: { endedAt: expiresAt, endReason: 'expired' },
    });
    if (count === 0) return;

    await tx.environment.update({
      where: { id: due.environmentId },
      data: releasedColumns(expiresAt),
    });
    await this.events.record(tx, {
      projectId: due.environment.projectId,
      environmentId: due.environmentId,
      actorId: null,
      data: { type: 'expired', reservedById: due.user.id, reservedByName: due.user.name },
      occurredAt: expiresAt,
      dedupeKey: `expire:${due.id}`,
    });
  }
}
