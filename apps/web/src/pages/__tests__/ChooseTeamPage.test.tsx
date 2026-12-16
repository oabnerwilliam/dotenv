import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../../lib/supabase';
import { focusTitleOn } from '../../lib/titleFocus';
import { meAnswers, NO_TEAM, NO_TEAM_CLOSED, renderApp } from '../../test/renderApp';
import { logoutAnswers, seedSession, storedSession } from '../../test/session';

const TITLE = { level: 1, name: 'Você ainda não faz parte de uma equipe' } as const;

function option(name: string) {
  return screen.getByRole('heading', { level: 2, name }).closest('li') as HTMLElement;
}

describe('ChooseTeamPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('mostra o título em h1, as duas opções, o e-mail em uso e "Sair"', async () => {
    seedSession();
    meAnswers(NO_TEAM);

    renderApp('/onboarding');

    expect(await screen.findByRole('heading', TITLE)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('term')).toHaveTextContent('E-mail em uso');
    expect(screen.getByRole('definition')).toHaveTextContent('alex@acme.example');
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('com a criação liberada, "Criar equipe" é um link para o formulário', async () => {
    seedSession();
    meAnswers(NO_TEAM);
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    const create = within(option('Criar uma equipe')).getByRole('link', { name: 'Criar equipe' });
    expect(create).toHaveAccessibleDescription(
      'Você vira admin, cria o primeiro projeto e convida quem trabalha com você.',
    );
    await app.user.click(create);

    expect(await screen.findByRole('heading', { level: 1, name: 'Crie a equipe' })).toBeVisible();
    expect(app.path()).toBe('/onboarding/equipe');
  });

  it('"Entrar em equipe" é um link para a tela de convites e busca', async () => {
    seedSession();
    meAnswers(NO_TEAM);
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    const join = within(option('Entrar em uma equipe')).getByRole('link', {
      name: 'Entrar em equipe',
    });
    expect(join).toHaveAccessibleDescription(/Aceite um convite que você recebeu/);
    expect(within(option('Entrar em uma equipe')).queryByText('Em breve')).toBeNull();
    await app.user.click(join);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Entrar em uma equipe' }),
    ).toBeVisible();
    expect(app.path()).toBe('/onboarding/entrar');
  });

  it('avisa quantos convites esperam a pessoa', async () => {
    seedSession();
    meAnswers({ ...NO_TEAM, inviteCount: 2 });
    renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    expect(within(option('Entrar em uma equipe')).getByText('2 convites')).toBeVisible();
  });

  it('com um pedido enviado, diz para qual equipe e qual espera', async () => {
    seedSession();
    meAnswers({
      ...NO_TEAM,
      joinRequest: {
        id: 'r1',
        team: { name: 'Vega', slug: 'vega' },
        createdAt: '2026-12-10T12:00:00.000Z',
      },
    });
    renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    const join = option('Entrar em uma equipe');
    expect(within(join).getByText('Pedido enviado')).toBeVisible();
    expect(
      within(join).getByRole('link', { name: 'Entrar em equipe' }),
    ).toHaveAccessibleDescription('Seu pedido para entrar na equipe Vega espera um admin.');
  });

  it('sem permissão para criar, a opção continua à vista, desativada e com o motivo', async () => {
    seedSession();
    meAnswers(NO_TEAM_CLOSED);
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    const create = within(option('Criar uma equipe')).getByRole('button', { name: 'Criar equipe' });
    expect(within(option('Criar uma equipe')).queryByRole('link')).toBeNull();
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(create).toHaveAccessibleDescription(
      'A criação de equipes não está liberada para esta conta.',
    );
    expect(within(option('Criar uma equipe')).getByText('Indisponível')).toBeVisible();

    await app.user.click(create);
    expect(app.path()).toBe('/onboarding');
  });

  it('o botão desativado continua recebendo o foco do teclado', async () => {
    seedSession();
    meAnswers(NO_TEAM_CLOSED);
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    const create = within(option('Criar uma equipe')).getByRole('button', { name: 'Criar equipe' });
    await app.user.tab();
    expect(create).toHaveFocus();
  });

  it('quem chega por ter perdido o acesso começa no título', async () => {
    seedSession();
    meAnswers(NO_TEAM_CLOSED);
    focusTitleOn('/onboarding');

    renderApp('/onboarding');

    const title = await screen.findByRole('heading', TITLE);
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('"Sair" encerra a sessão, limpa o cache e leva ao login', async () => {
    seedSession();
    meAnswers(NO_TEAM);
    const logouts = logoutAnswers(204);
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);

    await app.user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(storedSession()).toBeNull();
    const cached = app.client.getQueryCache().getAll();
    expect(cached.filter((query) => query.state.data !== undefined)).toEqual([]);
    expect(logouts).toEqual(['local']);
  });

  it('durante a saída, só "Sair" e "Criar equipe" ficam parados: o link deixa de navegar', async () => {
    seedSession();
    meAnswers(NO_TEAM);
    // A saída não termina: a tela fica no meio dela.
    vi.spyOn(supabase.auth, 'signOut').mockReturnValue(new Promise(() => {}));
    const app = renderApp('/onboarding');
    await screen.findByRole('heading', TITLE);
    const leave = screen.getByRole('button', { name: 'Sair' });

    await app.user.click(leave);

    expect(await screen.findByText('Saindo…')).toHaveAttribute('role', 'status');
    expect(leave).toHaveAttribute('aria-disabled', 'true');
    const create = within(option('Criar uma equipe')).getByRole('button', { name: 'Criar equipe' });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: 'Criar equipe' })).toBeNull();
    await app.user.click(create);
    expect(app.path()).toBe('/onboarding');
  });
});
