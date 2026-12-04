import type { Prisma } from '../generated/prisma/client';
import { adminsOnly, notInTeam } from './access-errors';
import type { Member as Actor } from './request';

// O `TeamGuard` conferiu antes da trava; enquanto esperava, quem age pode ter sido removido ou
// rebaixado.
export async function assertStillAdmin(tx: Prisma.TransactionClient, actor: Actor): Promise<void> {
  const current = await tx.membership.findFirst({
    where: { userId: actor.userId, teamId: actor.teamId },
    select: { role: true },
  });
  if (!current) throw notInTeam();
  if (current.role !== 'admin') throw adminsOnly();
}
