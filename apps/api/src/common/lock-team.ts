import type { Prisma } from '../generated/prisma/client';

/**
 * Trava a linha da equipe até o fim da transação. Quem mexe em membros ou convites chama isto
 * antes de qualquer outra consulta: as operações da mesma equipe passam uma de cada vez, e o que
 * uma conferiu continua valendo quando ela grava.
 *
 * `FOR NO KEY UPDATE` exclui outra trava igual, mas não bloqueia a conferência de chave
 * estrangeira de quem grava, por exemplo, um projeto da equipe.
 */
export async function lockTeam(tx: Prisma.TransactionClient, teamId: string): Promise<void> {
  // Template do `$queryRaw`: o `teamId` vai como parâmetro, nunca colado no SQL.
  await tx.$queryRaw`SELECT 1 FROM "teams" WHERE "id" = ${teamId}::uuid FOR NO KEY UPDATE`;
}
