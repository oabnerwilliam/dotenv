import { Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../app-error';
import { lockProject } from '../lock-project';

const TEAM_ID = '00000000-0000-4000-8000-000000000001';
const PROJECT_ID = '00000000-0000-4000-8000-000000000002';

// O formato com que o Prisma 7 entrega um erro do Postgres num `$queryRaw`.
const rawQueryError = (sqlState: string) =>
  new Prisma.PrismaClientKnownRequestError('Raw query failed.', {
    code: 'P2010',
    clientVersion: Prisma.prismaVersion.client,
    meta: { driverAdapterError: { cause: { originalCode: sqlState } } },
  });

const txWith = ($queryRaw: jest.Mock) => ({ $queryRaw }) as unknown as Prisma.TransactionClient;

const lock = ($queryRaw: jest.Mock) => lockProject(txWith($queryRaw), TEAM_ID, PROJECT_ID);

describe('lockProject', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('trava a linha do projeto ativo da equipe, com os ids como parâmetros', async () => {
    const query = jest.fn().mockResolvedValue([{ locked: 1 }]);

    await expect(lock(query)).resolves.toBeUndefined();

    const [strings, ...values] = query.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    const sql = strings.join('?').replace(/\s+/g, ' ');
    expect(sql).toContain('"id" = ?::uuid AND "team_id" = ?::uuid AND "archived_at" IS NULL');
    expect(sql).toContain('FOR NO KEY UPDATE');
    expect(values).toEqual([PROJECT_ID, TEAM_ID]);
  });

  it('sem linha (outra equipe ou arquivado) lança NOT_FOUND', async () => {
    await expect(lock(jest.fn().mockResolvedValue([]))).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Projeto não encontrado.',
    });
  });

  it('prazo estourado no servidor (57014) vira o mesmo CONFLICT da trava da equipe', async () => {
    const error: unknown = await lock(jest.fn().mockRejectedValue(rawQueryError('57014'))).catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      code: 'CONFLICT',
      message: 'Outra alteração está em andamento. Tente de novo.',
      fields: undefined,
    });
    expect(warn.mock.calls).toEqual([['Trava do projeto não obtida no prazo; respondido 409.']]);
  });

  it('os outros erros passam intactos', async () => {
    const original = rawQueryError('22P02');

    await expect(lock(jest.fn().mockRejectedValue(original))).rejects.toBe(original);
    expect(warn).not.toHaveBeenCalled();
  });
});
