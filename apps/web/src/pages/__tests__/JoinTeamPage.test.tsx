import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { projectsAnswers } from '../../test/projects';
import { MEMBER, meAnswers, NO_TEAM, renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { seedSession } from '../../test/session';

const API = 'http://localhost:3333';
const TITLE = { level: 1, name: 'Entrar em uma equipe' } as const;

const INVITE = {
  id: 'i1',
  team: { name: 'Vega', slug: 'vega' },
  invitedBy: { name: 'Bia Lima', email: 'bia@vega.example' },
  role: 'member',
  createdAt: '2026-12-10T12:00:00.000Z',
};
const REQUEST = {
  id: 'r1',
  team: { name: 'Lyra', slug: 'lyra' },
  createdAt: '2026-12-11T12:00:00.000Z',
};

/** Faz a lista de convites recebidos responder. */
function invitesAnswers(body: object[], status = 200) {
  server.use(http.get(`${API}/me/invites`, () => HttpResponse.json(body, { status })));
}

/** Faz a busca responder e devolve os textos pedidos. */
function searchAnswers(results: object[]) {
  const asked: string[] = [];
  server.use(
    http.get(`${API}/teams/search`, ({ request }) => {
      asked.push(new URL(request.url).searchParams.get('q') ?? '');
      return HttpResponse.json(results);
    }),
  );
  return asked;
}

async function openPage(me: object = NO_TEAM) {
  seedSession();
  meAnswers(me);
  const app = renderApp('/onboarding/entrar');
  await screen.findByRole('heading', TITLE);
  return app;
}

describe('JoinTeamPage — convites recebidos', () => {
  it('lista o convite com a equipe, o endereço, quem convidou e o papel', async () => {
    invitesAnswers([INVITE]);
    await openPage();

    const item = (await screen.findByText('Vega')).closest('li') as HTMLElement;
    expect(within(item).getByText('vega')).toBeVisible();
    expect(item).toHaveTextContent('como Membro');
    expect(item).toHaveTextContent('Convidado por Bia Lima (bia@vega.example) em 10/12/2026');
    expect(
      within(item).getByRole('button', { name: /Aceitar o convite da equipe Vega/ }),
    ).toBeVisible();
    expect(
      within(item).getByRole('button', { name: /Recusar o convite da equipe Vega/ }),
    ).toBeVisible();
  });

  it('sem convites, explica o que fazer', async () => {
    invitesAnswers([]);
    await openPage();

    expect(await screen.findByText(/Nenhum convite para este e-mail/)).toBeVisible();
  });

  it('se a lista falhar, mostra o erro e deixa tentar de novo', async () => {
    server.use(
      http.get(`${API}/me/invites`, () => HttpResponse.json({ code: 'X' }, { status: 500 })),
    );
    const { user } = await openPage();

    expect(await screen.findByText('Não foi possível carregar os convites')).toBeVisible();
    invitesAnswers([INVITE]);
    await user.click(screen.getByRole('button', { name: /Tentar de novo/ }));

    expect(await screen.findByText('Vega')).toBeVisible();
  });

  it('aceitar leva ao board da equipe', async () => {
    invitesAnswers([INVITE]);
    projectsAnswers([{ id: 'p1', name: 'Atlas', slug: 'atlas' }]);
    const { user, path } = await openPage();
    const received: string[] = [];
    server.use(
      http.post(`${API}/me/invites/i1/accept`, ({ request }) => {
        received.push(request.method);
        // Daqui em diante a API diz que a pessoa é membro.
        meAnswers(MEMBER);
        return HttpResponse.json({
          ...MEMBER,
          team: { ...MEMBER.team, name: 'Vega', slug: 'vega' },
        });
      }),
    );

    await user.click(
      await screen.findByRole('button', { name: /Aceitar o convite da equipe Vega/ }),
    );

    await waitFor(() => expect(path()).toBe('/p/atlas'));
    expect(received).toEqual(['POST']);
  });

  it('recusar tira o convite da lista e o foco vai ao título da seção', async () => {
    invitesAnswers([INVITE]);
    const { user } = await openPage();
    server.use(
      http.post(`${API}/me/invites/i1/decline`, () => {
        invitesAnswers([]);
        return HttpResponse.json(INVITE);
      }),
    );

    await user.click(
      await screen.findByRole('button', { name: /Recusar o convite da equipe Vega/ }),
    );

    expect(await screen.findByText(/Nenhum convite para este e-mail/)).toBeVisible();
    expect(screen.queryByText('Vega')).toBeNull();
  });

  it('convite que sumiu mostra o erro no próprio item', async () => {
    invitesAnswers([INVITE]);
    const { user } = await openPage();
    server.use(
      http.post(`${API}/me/invites/i1/accept`, () =>
        HttpResponse.json(
          { code: 'INVITE_NOT_FOUND', message: 'Convite não encontrado' },
          { status: 404 },
        ),
      ),
    );

    await user.click(
      await screen.findByRole('button', { name: /Aceitar o convite da equipe Vega/ }),
    );

    expect(await screen.findByRole('alert')).toBeVisible();
  });

  it('dois cliques seguidos em "Aceitar" mandam um só pedido', async () => {
    invitesAnswers([INVITE]);
    const { user } = await openPage();
    let calls = 0;
    server.use(
      http.post(`${API}/me/invites/i1/accept`, async () => {
        calls += 1;
        await delay('infinite');
        return HttpResponse.json(MEMBER);
      }),
    );

    const accept = await screen.findByRole('button', { name: /Aceitar o convite da equipe Vega/ });
    await user.click(accept);
    await user.click(accept);

    expect(calls).toBe(1);
    expect(accept).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('JoinTeamPage — busca e pedido', () => {
  it('pede dicas e não busca com menos de 3 letras', async () => {
    invitesAnswers([]);
    const asked = searchAnswers([]);
    const { user } = await openPage();

    const field = screen.getByRole('searchbox', { name: 'Nome da equipe' });
    expect(field).toHaveAccessibleDescription(/Digite pelo menos 3 letras/);
    await user.type(field, 'ac');
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(asked).toEqual([]);
  });

  it('busca depois da pausa e lista os resultados', async () => {
    invitesAnswers([]);
    const asked = searchAnswers([{ name: 'Acme', slug: 'acme' }]);
    const { user } = await openPage();

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'acm');

    const item = (await screen.findByText('Acme')).closest('li') as HTMLElement;
    expect(within(item).getByText('acme')).toBeVisible();
    expect(asked).toEqual(['acm']);
  });

  it('sem resultados, diz que nada foi achado', async () => {
    invitesAnswers([]);
    searchAnswers([]);
    const { user } = await openPage();

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'zzz');

    expect(await screen.findByText(/Nenhuma equipe encontrada para “zzz”/)).toBeVisible();
  });

  it('muitas buscas seguidas mostram o aviso do limite', async () => {
    invitesAnswers([]);
    server.use(
      http.get(`${API}/teams/search`, () =>
        HttpResponse.json({ code: 'RATE_LIMITED', message: 'Muitas requisições' }, { status: 429 }),
      ),
    );
    const { user } = await openPage();

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'acm');

    expect(await screen.findByText('Muitas buscas seguidas')).toBeVisible();
  });

  it('pedir para entrar envia o endereço e passa a mostrar o pedido, sem a busca', async () => {
    invitesAnswers([]);
    searchAnswers([{ name: 'Lyra', slug: 'lyra' }]);
    const { user } = await openPage();
    const received: unknown[] = [];
    server.use(
      http.post(`${API}/join-requests`, async ({ request }) => {
        received.push(await request.json());
        meAnswers({ ...NO_TEAM, joinRequest: REQUEST });
        return HttpResponse.json(REQUEST, { status: 201 });
      }),
    );

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'lyr');
    await user.click(
      await screen.findByRole('button', { name: /Pedir para entrar na equipe Lyra/ }),
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Pedido enviado' })).toBeVisible();
    expect(received).toEqual([{ slug: 'lyra' }]);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByText(/Um admin precisa aprovar/)).toBeVisible();
  });

  it('com um pedido pendente, cancelar devolve a busca', async () => {
    invitesAnswers([]);
    const { user } = await openPage({ ...NO_TEAM, joinRequest: REQUEST });
    server.use(
      http.delete(`${API}/join-requests/r1`, () => {
        meAnswers(NO_TEAM);
        return HttpResponse.json(REQUEST);
      }),
    );

    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancelar pedido' }));

    expect(await screen.findByRole('searchbox', { name: 'Nome da equipe' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Pedido enviado' })).toBeNull();
  });

  it('o erro de um pedido recusado aparece sem apagar a lista', async () => {
    invitesAnswers([]);
    searchAnswers([{ name: 'Lyra', slug: 'lyra' }]);
    const { user } = await openPage();
    server.use(
      http.post(`${API}/join-requests`, () =>
        HttpResponse.json(
          { code: 'TOO_MANY_REQUESTS', message: 'Você já pediu muitas vezes' },
          { status: 429 },
        ),
      ),
    );

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'lyr');
    await user.click(
      await screen.findByRole('button', { name: /Pedir para entrar na equipe Lyra/ }),
    );

    expect(await screen.findByText('Não foi possível pedir para entrar')).toBeVisible();
    expect(screen.getByText('Lyra')).toBeVisible();
  });
});

describe('JoinTeamPage — dados que ficaram velhos', () => {
  it('aceitar o convite não deixa as listas da equipe anterior no cache', async () => {
    invitesAnswers([INVITE]);
    projectsAnswers([{ id: 'p1', name: 'Atlas', slug: 'atlas' }]);
    const { user, client, path } = await openPage();
    // O que a equipe anterior deixou: uma lista de conexões ainda "fresca" para a próxima tela.
    client.setQueryData(['connections', 'user-alex'], [{ id: 'velha' }]);
    server.use(
      http.post(`${API}/me/invites/i1/accept`, () => {
        meAnswers(MEMBER);
        return HttpResponse.json(MEMBER);
      }),
    );

    await user.click(
      await screen.findByRole('button', { name: /Aceitar o convite da equipe Vega/ }),
    );
    await waitFor(() => expect(path()).toBe('/p/atlas'));

    await waitFor(() =>
      // A tela do board não pede conexões: a consulta velha ficou zerada, sem dado.
      expect(client.getQueryData(['connections', 'user-alex'])).toBeUndefined(),
    );
  });

  it('pedido recusado com 409 (já tem pedido) relê o /me e mostra o pedido que existe', async () => {
    invitesAnswers([]);
    searchAnswers([{ name: 'Lyra', slug: 'lyra' }]);
    const { user } = await openPage();
    server.use(
      http.post(`${API}/join-requests`, () => {
        // Outra aba já tinha feito o pedido: o /me, daqui em diante, o mostra.
        meAnswers({ ...NO_TEAM, joinRequest: REQUEST });
        return HttpResponse.json(
          { code: 'CONFLICT', message: 'Você já tem um pedido esperando.' },
          { status: 409 },
        );
      }),
    );

    await user.type(screen.getByRole('searchbox', { name: 'Nome da equipe' }), 'lyr');
    await user.click(
      await screen.findByRole('button', { name: /Pedir para entrar na equipe Lyra/ }),
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Pedido enviado' })).toBeVisible();
  });
});

describe('JoinTeamPage — navegação', () => {
  it('"Voltar" leva à escolha de equipe', async () => {
    invitesAnswers([]);
    const { user, path } = await openPage();

    await user.click(screen.getByRole('link', { name: 'Voltar' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Você ainda não faz parte/ }),
    ).toBeVisible();
    expect(path()).toBe('/onboarding');
  });

  it('quem já tem equipe não vê a tela', async () => {
    seedSession();
    meAnswers(MEMBER);
    projectsAnswers([{ id: 'p1', name: 'Atlas', slug: 'atlas' }]);
    const { path } = renderApp('/onboarding/entrar');

    await waitFor(() => expect(path()).toBe('/p/atlas'));
  });
});
