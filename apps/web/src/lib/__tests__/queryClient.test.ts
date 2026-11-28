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

const MEMBERS_KEY = ['members', 'u1'];

describe.each([
  ['consulta', failQuery],
  ['mutação', failMutation],
])('papel mudado por fora, visto numa %s', (_kind, fail) => {
  function clientWithMembers() {
    const client = createQueryClient();
    client.setQueryData(MEMBERS_KEY, { members: [], invites: [] });
    return client;
  }
  const asksMembersAgain = (client: QueryClient) =>
    client.getQueryState(MEMBERS_KEY)?.isInvalidated;

  it('FORBIDDEN pede a lista de membros de novo', async () => {
    const client = clientWithMembers();

    await fail(client, new ApiError(403, 'FORBIDDEN', 'x'));

    expect(asksMembersAgain(client)).toBe(true);
  });

  // Quem saiu da equipe vai para outra tela: pedir a lista só daria outra recusa.
  it('NOT_INVITED não pede a lista', async () => {
    const client = clientWithMembers();

    await fail(client, new ApiError(403, 'NOT_INVITED', 'x'));

    expect(asksMembersAgain(client)).toBe(false);
  });
});

describe('FORBIDDEN na própria lista de membros', () => {
  it('pede o /me, sem pedir a lista de novo em laço', async () => {
    const client = clientWithMe();
    const queryFn = vi.fn(() => Promise.reject(new ApiError(403, 'FORBIDDEN', 'x')));
    const observer = new QueryObserver(client, { queryKey: MEMBERS_KEY, queryFn });
    const unsubscribe = observer.subscribe(() => {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    unsubscribe();

    expect(queryFn).toHaveBeenCalledOnce();
    expect(asksMeAgain(client)).toBe(true);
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
