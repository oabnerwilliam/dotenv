import { Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { projectNotFound } from '../projects/project-not-found';
import { withLockTimeout } from './lock-timeout';

const logger = new Logger('lockProject');

/**
 * Trava a linha do projeto ativo da equipe até o fim da transação. Toda escrita em serviços e
 * ambientes chama isto antes de qualquer outra consulta: as do mesmo projeto passam uma de cada
 * vez, e o que uma conferiu (nome livre, limite, ordem) continua valendo quando ela grava.
 *
 * Sem linha (projeto de outra equipe, ou arquivado enquanto esperava) lança `NOT_FOUND`. Prazo
 * estourado lança `CONFLICT` (`withLockTimeout`).
 */
export async function lockProject(
  tx: Prisma.TransactionClient,
  teamId: string,
  projectId: string,
): Promise<void> {
  const locked = await withLockTimeout(
    logger,
    'Trava do projeto não obtida no prazo; respondido 409.',
    // Template do `$queryRaw`: os ids vão como parâmetros, nunca colados no SQL.
    () => tx.$queryRaw<unknown[]>`
      SELECT 1 FROM "projects"
      WHERE "id" = ${projectId}::uuid AND "team_id" = ${teamId}::uuid AND "archived_at" IS NULL
      FOR NO KEY UPDATE
    `,
  );
  if (locked.length === 0) throw projectNotFound();
}
