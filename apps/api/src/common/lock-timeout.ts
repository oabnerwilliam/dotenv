import { Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AppError } from './app-error';

// `query_canceled` do Postgres: é com ele que o `statement_timeout` interrompe a consulta.
const QUERY_CANCELED = '57014';

/**
 * Executa o pedido de uma trava. Se a espera passar do prazo do servidor, lança `CONFLICT`
 * pedindo nova tentativa; a transação é desfeita e nada é gravado. Registra o aviso, para a
 * trava frequente aparecer nos registros. Os demais erros seguem como vieram.
 *
 * O `warning` é um texto fixo: sem ids, e-mails nem a mensagem do erro.
 */
export async function withLockTimeout<T>(
  logger: Logger,
  warning: string,
  lock: () => PromiseLike<T>,
): Promise<T> {
  try {
    return await lock();
  } catch (error) {
    if (!isQueryCanceled(error)) throw error;
    logger.warn(warning);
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
