import { QueryObserver, type QueryClient } from '@tanstack/react-query';
import type { ErrorCode } from '@env/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api';
import { createQueryClient } from '../queryClient';

function attemptsFor(error: Error) {
  const queryFn = vi.fn(() => Promise.reject(error));
  return createQueryClient()
    .fetchQuery({ queryKey: ['teste'], queryFn, retryDelay: 0 })
    .catch(() => queryFn.mock.calls.length);
}

describe('createQueryClient', () => {
  it.each([400, 401, 403, 404, 409, 429])(
    'não repete a consulta que recebeu %i',
    async (status) => {
      await expect(attemptsFor(new ApiError(status, 'INTERNAL', 'x'))).resolves.toBe(1);
    },
  );

  it.each([
    ['erro do servidor', new ApiError(500, 'INTERNAL', 'x')],
    ['falha de rede', new ApiError(0, 'INTERNAL', 'x')],
    ['erro qualquer', new Error('x')],
  ])('tenta mais três vezes em %s', async (_name, error) => {
    await expect(attemptsFor(error)).resolves.toBe(4);
  });
});

const ME_KEY = ['me', 'u1'];

function clientWithMe() {
  const client = createQueryClient();
  client.setQueryData(ME_KEY, { state: 'member' });
  return client;
}

const asksMeAgain = (client: QueryClient) => client.getQueryState(ME_KEY)?.isInvalidated;

const failQuery = (client: QueryClient, error: Error) =>
  client
    .fetchQuery({ queryKey: ['teste'], queryFn: () => Promise.reject(error), retry: false })
    .catch(() => {});

const failMutation = (client: QueryClient, error: Error) =>
  client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(error) })
    .execute(undefined)
    .catch(() => {});

describe.each([
  ['consulta', failQuery],
  ['mutação', failMutation],
])('perda de acesso numa %s', (_kind, fail) => {
  it.each<ErrorCode>(['NOT_INVITED', 'FORBIDDEN'])('%s pede o /me de novo', async (code) => {
    const client = clientWithMe();

    await fail(client, new ApiError(403, code, 'x'));

    expect(asksMeAgain(client)).toBe(true);
  });

  it.each([
    ['sem sessão', new ApiError(401, 'UNAUTHENTICATED', 'x')],
    ['não encontrado', new ApiError(404, 'NOT_FOUND', 'x')],
    ['conflito', new ApiError(409, 'CONFLICT', 'x')],
    ['erro do servidor', new ApiError(500, 'INTERNAL', 'x')],
    ['erro qualquer', new Error('x')],
  ])('%s não mexe no /me', async (_name, error) => {
    const client = clientWithMe();

    await fail(client, error);

    expect(asksMeAgain(client)).toBe(false);
  });
});

describe('perda de acesso no próprio /me', () => {
  it('não se repete em laço', async () => {
    const client = createQueryClient();
    const queryFn = vi.fn(() => Promise.reject(new ApiError(403, 'FORBIDDEN', 'x')));
    const observer = new QueryObserver(client, { queryKey: ME_KEY, queryFn });
    const unsubscribe = observer.subscribe(() => {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    unsubscribe();

    expect(queryFn).toHaveBeenCalledOnce();
  });
});
