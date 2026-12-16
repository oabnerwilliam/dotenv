import type { Prisma } from '../generated/prisma/client';

/**
 * Encerra o vínculo de uma pessoa com a equipe, para quem remove e para quem sai. Chamar dentro de
 * uma transação com a equipe travada. A pessoa continua registrada (as reservas e os eventos dela
 * ficam) e pode ser convidada ou pedir de novo.
 *
 * Os convites pendentes para os e-mails dela e os pedidos pendentes dela nesta equipe deixam de
 * valer.
 */
export async function endMembership(
  tx: Prisma.TransactionClient,
  args: { teamId: string; userId: string; emails: string[]; now: Date },
): Promise<void> {
  const { teamId, userId, emails, now } = args;
  await tx.membership.deleteMany({ where: { teamId, userId } });
  await tx.invite.updateMany({
    where: { teamId, email: { in: emails }, status: 'pending' },
    data: { status: 'canceled' },
  });
  await tx.joinRequest.updateMany({
    where: { teamId, userId, status: 'pending' },
    data: { status: 'canceled', decidedAt: now },
  });
}
