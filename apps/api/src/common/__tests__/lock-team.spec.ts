import { Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../app-error';
import { lockTeam } from '../lock-team';

// O formato com que o Prisma 7 entrega um erro do Postgres num `$queryRaw`. O erro real é
// exercitado no `members-resilience.int-spec`.
function rawQueryError(sqlState: string) {
  return new Prisma.PrismaClientKnownRequestError('Raw query failed.', {
    code: 'P2010',
    clientVersion: Prisma.prismaVersion.client,
    meta: { driverAdapterError: { cause: { originalCode: sqlState } } },
  });
}

const failingTx = (error: unknown) =>
  ({ $queryRaw: () => Promise.reject(error) }) as unknown as Prisma.TransactionClient;

const TEAM_ID = '00000000-0000-4000-8000-000000000000';

describe('lockTeam', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('prazo estourado no servidor (57014) vira CONFLICT sem fields', async () => {
    const error: unknown = await lockTeam(failingTx(rawQueryError('57014')), TEAM_ID).catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      code: 'CONFLICT',
      message: 'Outra alteração está em andamento. Tente de novo.',
      fields: undefined,
    });
  });

  it('registra um aviso de texto fixo, sem id da equipe nem a mensagem do erro', async () => {
    await lockTeam(failingTx(rawQueryError('57014')), TEAM_ID).catch(() => undefined);

    // A lista inteira de argumentos: nada além do texto vai para o registro.
    expect(warn.mock.calls).toEqual([['Trava da equipe não obtida no prazo; respondido 409.']]);
  });

  it.each([
    ['de outro código do banco', rawQueryError('22P02')],
    ['do prazo do driver', new Error('Query read timeout')],
    [
      'do Prisma sem detalhes',
      new Prisma.PrismaClientKnownRequestError('Raw query failed.', {
        code: 'P2010',
        clientVersion: Prisma.prismaVersion.client,
      }),
    ],
  ])('erro %s passa intacto (continua 500)', async (_label, original) => {
    await expect(lockTeam(failingTx(original), TEAM_ID)).rejects.toBe(original);
    expect(warn).not.toHaveBeenCalled();
  });
});
