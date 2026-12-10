import type { Prisma } from '../generated/prisma/client';

// Serve a transação e o cliente do banco: só precisa ler reservas e bloqueios.
type Reader = Pick<Prisma.TransactionClient, 'reservation' | 'block'>;

/**
 * Os ambientes, entre `environmentIds`, que têm reserva em vigor ou bloqueio aberto. As automações
 * (status automático e liberação automática) nunca mexem neles: o status exibido não é o uso
 * (`calcularStatus` em `@env/shared`). Chamar dentro da transação que já travou o projeto.
 */
export async function heldEnvironmentIds(
  tx: Reader,
  environmentIds: string[],
  now: Date,
): Promise<Set<string>> {
  if (environmentIds.length === 0) return new Set();
  const [reservations, blocks] = await Promise.all([
    tx.reservation.findMany({
      where: { environmentId: { in: environmentIds }, endedAt: null },
      select: { environmentId: true, expiresAt: true },
    }),
    tx.block.findMany({
      where: { environmentId: { in: environmentIds }, endedAt: null },
      select: { environmentId: true },
    }),
  ]);
  const held = new Set(blocks.map((block) => block.environmentId));
  for (const reservation of reservations) {
    // "Até liberar" nunca vence; senão, no instante do vencimento a reserva já não vale.
    if (reservation.expiresAt === null || reservation.expiresAt > now) {
      held.add(reservation.environmentId);
    }
  }
  return held;
}
