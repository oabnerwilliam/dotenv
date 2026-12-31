import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { connectionsBackend } from '../../../../test/connections';
import { ALEX, BRUNO, membersBackend } from '../../../../test/members';
import { MEMBER, meAnswers, NO_TEAM, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

const API = 'http://localhost:3333';

async function openOverview(me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  connectionsBackend();
  const app = renderApp('/equipe');
  await screen.findByRole('heading', { level: 1, name: 'Acme' });
  return app;
}

const asMember = { ...MEMBER, role: 'member' } as const;
const visibility = () => screen.findByRole('switch', { name: /busca/ });

describe('Aparecer na busca', () => {
  it('o admin vê o estado atual e liga a opção', async () => {
    membersBackend();
    const { user } = await openOverview();
    const received: unknown[] = [];
    server.use(
      http.patch(`${API}/team`, async ({ request }) => {
        received.push(await request.json());
        meAnswers({ ...MEMBER, team: { ...MEMBER.team, discoverable: true } });
        return HttpResponse.json({ discoverable: true });
      }),
    );

    const toggle = await visibility();
    expect(toggle).toHaveAccessibleName('Oculta da busca');
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/Pedidos que já esperam continuam valendo/);
    await user.click(toggle);

    await waitFor(() => expect(toggle).toHaveAccessibleName('Aparece na busca'));
    expect(toggle).toBeChecked();
    expect(received).toEqual([{ discoverable: true }]);
  });

  it('o membro vê a opção desativada, com o motivo, e não consegue mudar', async () => {
    membersBackend();
    const { user } = await openOverview(asMember);
    let sent = 0;
    server.use(
      http.patch(`${API}/team`, () => {
        sent += 1;
        return HttpResponse.json({ discoverable: true });
      }),
    );

    const toggle = await visibility();
    expect(toggle).toHaveAttribute('aria-disabled', 'true');
    expect(toggle).toHaveAccessibleDescription('Só admins mudam esta opção.');
    await user.click(toggle);

    expect(toggle).not.toBeChecked();
    expect(sent).toBe(0);
  });

  it('se a gravação falhar, mostra o erro e a opção volta ao que era', async () => {
    membersBackend();
    const { user } = await openOverview();
    server.use(
      http.patch(`${API}/team`, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );

    const toggle = await visibility();
    await user.click(toggle);

    expect(await screen.findByText('Não foi possível mudar a opção')).toBeVisible();
    expect(toggle).not.toBeChecked();
  });
});

describe('Sair da equipe', () => {
  const open = async (user: Awaited<ReturnType<typeof openOverview>>['user']) => {
    await user.click(await screen.findByRole('button', { name: 'Sair da equipe' }));
    return screen.findByRole('dialog', { name: 'Sair da equipe' });
  };

  it('confirma e leva à escolha de equipe, com o foco no título', async () => {
    membersBackend();
    const { user, path } = await openOverview();
    server.use(
      http.post(`${API}/team/leave`, () => {
        meAnswers(NO_TEAM);
        return HttpResponse.json(NO_TEAM);
      }),
    );

    const dialog = await open(user);
    expect(dialog).toHaveTextContent('Para voltar, um admin precisa convidar você');
    await user.click(within(dialog).getByRole('button', { name: 'Sair da equipe' }));

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    expect(path()).toBe('/onboarding');
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('quem é a única pessoa vê que a equipe fica vazia e oculta', async () => {
    membersBackend({ members: [ALEX], invites: [] });
    const { user } = await openOverview();
    await waitFor(() => expect(screen.getByText(/1 pessoa · 1 admin/)).toBeInTheDocument());

    const dialog = await open(user);

    expect(dialog).toHaveTextContent('Você é a única pessoa da equipe');
    expect(dialog).toHaveTextContent('fica vazia e oculta da busca');
  });

  it('o último admin com mais gente na equipe recebe o motivo e o atalho para Membros', async () => {
    membersBackend({ members: [ALEX, BRUNO], invites: [] });
    const { user } = await openOverview();
    server.use(
      http.post(`${API}/team/leave`, () =>
        HttpResponse.json(
          {
            code: 'STATE_CHANGED',
            message: 'Você é o único admin da equipe. Torne outra pessoa admin antes de sair.',
          },
          { status: 409 },
        ),
      ),
    );

    const dialog = await open(user);
    await user.click(within(dialog).getByRole('button', { name: 'Sair da equipe' }));

    expect(await within(dialog).findByText(/único admin da equipe/)).toBeVisible();
    const link = within(dialog).getByRole('link', { name: 'Ir para Membros' });
    expect(link).toHaveAttribute('href', '/equipe/membros');
    // Não adianta tentar de novo: o botão fecha.
    expect(within(dialog).getByRole('button', { name: 'Sair da equipe' })).toBeDisabled();
  });

  it('uma trava da equipe não obtida no prazo (409) não leva a Membros: é só tentar de novo', async () => {
    membersBackend({ members: [ALEX, BRUNO], invites: [] });
    const { user } = await openOverview();
    server.use(
      http.post(`${API}/team/leave`, () =>
        HttpResponse.json({ code: 'CONFLICT', message: 'Tente de novo.' }, { status: 409 }),
      ),
    );

    const dialog = await open(user);
    await user.click(within(dialog).getByRole('button', { name: 'Sair da equipe' }));

    expect(await within(dialog).findByText('Tente de novo.')).toBeVisible();
    expect(within(dialog).queryByRole('link', { name: 'Ir para Membros' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Sair da equipe' })).toBeEnabled();
  });

  it('depois de sair, nada da equipe antiga continua no cache, só o /me', async () => {
    membersBackend();
    const { user, client } = await openOverview();
    await screen.findByText(/3 pessoas/);
    const withData = () =>
      client
        .getQueryCache()
        .getAll()
        .filter((query) => query.queryKey[0] !== 'me' && query.state.data !== undefined);
    expect(withData().length).toBeGreaterThan(0);
    server.use(
      http.post(`${API}/team/leave`, () => {
        meAnswers(NO_TEAM);
        return HttpResponse.json(NO_TEAM);
      }),
    );

    const dialog = await open(user);
    await user.click(within(dialog).getByRole('button', { name: 'Sair da equipe' }));
    await screen.findByRole('heading', { level: 1, name: /Você ainda não faz parte/ });

    await waitFor(() => expect(withData()).toEqual([]));
  });

  it('dois cliques seguidos em "Sair" mandam um só pedido', async () => {
    membersBackend();
    const { user } = await openOverview();
    let calls = 0;
    server.use(
      http.post(`${API}/team/leave`, async () => {
        calls += 1;
        await delay('infinite');
        return HttpResponse.json(NO_TEAM);
      }),
    );

    const dialog = await open(user);
    const confirm = within(dialog).getByRole('button', { name: 'Sair da equipe' });
    await user.click(confirm);
    await user.click(confirm);

    expect(calls).toBe(1);
  });

  it('Cancelar fecha o modal sem sair e devolve o foco ao botão', async () => {
    membersBackend();
    const { user, path } = await openOverview();
    const opener = await screen.findByRole('button', { name: 'Sair da equipe' });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Sair da equipe' });

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(path()).toBe('/equipe');
    expect(opener).toHaveFocus();
  });
});
