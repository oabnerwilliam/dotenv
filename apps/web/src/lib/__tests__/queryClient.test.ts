import { MutationObserver, QueryObserver, type QueryClient } from '@tanstack/react-query';
import type { ErrorCode } from '@env/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, WRITE_TIMEOUT_MESSAGE } from '../api';
import { createQueryClient } from '../queryClient';
import { useSubmitFailure } from '../useSubmitFailure';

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

  // Cada tentativa esperaria o prazo inteiro: a tela ficaria minutos carregando.
  it('não repete a consulta que estourou o prazo', async () => {
    const timedOut = new ApiError(0, 'INTERNAL', 'x', undefined, true);

    await expect(attemptsFor(timedOut)).resolves.toBe(1);
  });

  // O servidor pode ter gravado: a tela precisa reler antes de a pessoa decidir o que fazer.
  it('um envio que estourou o prazo marca as consultas para reler', async () => {
    const client = createQueryClient();
    client.setQueryData(['teste'], 'velho');

    await failMutation(client, new ApiError(0, 'INTERNAL', 'x', undefined, true));

    expect(client.getQueryState(['teste'])?.isInvalidated).toBe(true);
  });

  it('um envio sem rede não relê nada', async () => {
    const client = createQueryClient();
    client.setQueryData(['teste'], 'velho');

    await failMutation(client, new ApiError(0, 'INTERNAL', 'x'));

    expect(client.getQueryState(['teste'])?.isInvalidated).toBe(false);
  });

  it.each([
    ['erro do servidor', new ApiError(500, 'INTERNAL', 'x')],
    ['falha de rede', new ApiError(0, 'INTERNAL', 'x')],
    ['erro qualquer', new Error('x')],
  ])('tenta mais três vezes em %s', async (_name, error) => {
    await expect(attemptsFor(error)).resolves.toBe(4);
  });
});

const ME_KEY = ['me', 'u1'];
const MEMBER_ME = { state: 'member', user: { email: 'alex@acme.example' } };
const LEFT_ME = {
  state: 'no_team',
  email: 'alex@acme.example',
  canCreateTeam: false,
  inviteCount: 0,
  joinRequest: null,
};

function clientWithMe() {
  const client = createQueryClient();
  client.setQueryData(ME_KEY, MEMBER_ME);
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

    // Em `NOT_INVITED` o pedido espera o cancelamento do `/me` em andamento.
    await vi.waitFor(() => expect(asksMeAgain(client)).toBe(true));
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
])('o que o /me diz depois de uma recusa numa %s', (_kind, fail) => {
  it('NOT_INVITED grava "sem equipe" no /me, sem esperar a nova consulta', async () => {
    const client = clientWithMe();

    await fail(client, new ApiError(403, 'NOT_INVITED', 'x'));

    await vi.waitFor(() => expect(client.getQueryData(ME_KEY)).toEqual(LEFT_ME));
  });

  it('um /me em andamento com a resposta antiga não sobrescreve o "sem equipe"', async () => {
    const client = clientWithMe();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const old = client
      .fetchQuery({
        queryKey: ME_KEY,
        queryFn: async () => {
          await gate;
          return MEMBER_ME;
        },
      })
      .catch(() => {});

    await fail(client, new ApiError(403, 'NOT_INVITED', 'x'));
    await vi.waitFor(() => expect(client.getQueryData(ME_KEY)).toEqual(LEFT_ME));
    release();
    await old;
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(client.getQueryData(ME_KEY)).toEqual(LEFT_ME);
  });

  it('FORBIDDEN não muda o que o /me disse', async () => {
    const client = clientWithMe();

    await fail(client, new ApiError(403, 'FORBIDDEN', 'x'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(client.getQueryData(ME_KEY)).toEqual(MEMBER_ME);
  });
});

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

describe('falha de um envio que ninguém mais acompanha', () => {
  /** Envia e, se `leaves`, tira quem acompanhava (o modal fechado) antes de a resposta chegar. */
  async function send(error: Error, leaves: boolean) {
    const client = createQueryClient();
    const observer = new MutationObserver(client, { mutationFn: () => Promise.reject(error) });
    const leave = observer.subscribe(() => {});
    const request = observer.mutate().catch(() => {});
    if (leaves) leave();
    await request;
    leave();
  }

  beforeEach(() => useSubmitFailure.getState().dismiss());

  it('avisa fora do modal, com o texto da API', async () => {
    await send(new ApiError(409, 'INTERNAL', 'Já existe um projeto com este endereço.'), true);

    expect(useSubmitFailure.getState().failure).toEqual({
      title: 'Não foi possível concluir o envio',
      message: 'Já existe um projeto com este endereço.',
    });
  });

  it('sem rede, o texto é o do design', async () => {
    await send(new ApiError(0, 'INTERNAL', 'Failed to fetch'), true);

    expect(useSubmitFailure.getState().failure?.message).toBe(
      'Confira sua conexão e tente de novo.',
    );
  });

  it('sem resposta no prazo, o texto avisa que pode ter sido gravado', async () => {
    await send(new ApiError(0, 'INTERNAL', WRITE_TIMEOUT_MESSAGE, undefined, true), true);

    expect(useSubmitFailure.getState().failure?.message).toBe(WRITE_TIMEOUT_MESSAGE);
  });

  it('não avisa quando o modal ainda está aberto: ele mesmo mostra a falha', async () => {
    await send(new ApiError(500, 'INTERNAL', 'Erro interno.'), false);

    expect(useSubmitFailure.getState().failure).toBeNull();
  });

  it('não avisa quando o mesmo formulário já enviou outra vez: ele continua na tela', async () => {
    const client = createQueryClient();
    const observer = new MutationObserver(client, {
      mutationFn: () => Promise.reject(new ApiError(500, 'INTERNAL', 'Erro interno.')),
    });
    const leave = observer.subscribe(() => {});
    const first = observer.mutate().catch(() => {});
    const second = observer.mutate().catch(() => {});
    await Promise.all([first, second]);
    leave();

    expect(useSubmitFailure.getState().failure).toBeNull();
  });

  it('não avisa quando a pessoa perdeu o acesso: a tela já muda sozinha', async () => {
    await send(new ApiError(403, 'NOT_INVITED', 'Você não está nesta equipe.'), true);

    expect(useSubmitFailure.getState().failure).toBeNull();
  });
});
