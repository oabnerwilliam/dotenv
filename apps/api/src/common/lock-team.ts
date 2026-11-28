import { Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AppError } from './app-error';

// `query_canceled` do Postgres: é com ele que o `statement_timeout` interrompe a consulta.
const QUERY_CANCELED = '57014';

const logger = new Logger('lockTeam');

/**
 * Trava a linha da equipe até o fim da transação. Quem mexe em membros ou convites chama isto
 * antes de qualquer outra consulta: as operações da mesma equipe passam uma de cada vez, e o que
 * uma conferiu continua valendo quando ela grava.
 *
 * `FOR NO KEY UPDATE` exclui outra trava igual, mas não bloqueia a conferência de chave
 * estrangeira de quem grava, por exemplo, um projeto da equipe.
 *
 * Se a espera pela trava passar do prazo do servidor, lança `CONFLICT` pedindo nova tentativa; a
 * transação é desfeita e nada é gravado. Registra um aviso, para a trava frequente aparecer nos
 * registros. Os demais erros seguem como vieram.
 */
export async function lockTeam(tx: Prisma.TransactionClient, teamId: string): Promise<void> {
  try {
    // Template do `$queryRaw`: o `teamId` vai como parâmetro, nunca colado no SQL.
    await tx.$queryRaw`SELECT 1 FROM "teams" WHERE "id" = ${teamId}::uuid FOR NO KEY UPDATE`;
  } catch (error) {
    if (!isQueryCanceled(error)) throw error;
    // Texto fixo: sem ids, e-mails nem a mensagem do erro.
    logger.warn('Trava da equipe não obtida no prazo; respondido 409.');
    throw new AppError('CONFLICT', 'Outra alteração está em andamento. Tente de novo.');
  }
}

// Num `$queryRaw`, o Prisma 7 embrulha todo erro do banco em `P2010`; o código do Postgres vem no
// erro do adaptador, dentro de `meta`. Conferimos o código, e não a mensagem, que muda com o
// idioma do servidor.
function isQueryCanceled(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const meta = error.meta as
    { driverAdapterError?: { cause?: { originalCode?: unknown } } } | undefined;
  return meta?.driverAdapterError?.cause?.originalCode === QUERY_CANCELED;
}
