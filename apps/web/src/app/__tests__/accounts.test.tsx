// Várias contas no mesmo navegador, com o app inteiro montado.
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signOutCurrent } from '../../lib/accountActions';
import { ACCOUNTS_KEY, readAccounts } from '../../lib/accounts';
import { restartApp } from '../../lib/navigation';
import { forgetReturnPath, readReturnPath, saveReturnPath } from '../../lib/returnPath';
import { supabase } from '../../lib/supabase';
import { MEMBERS_URL } from '../../test/members';
import {
  EMAIL_UNVERIFIED,
  MEMBER,
  meAnswers,
  NO_TEAM,
  NO_TEAM_CLOSED,
  renderApp,
} from '../../test/renderApp';
import { server } from '../../test/server';
import {
  ALEX,
  BIA,
  logoutAnswers,
  logoutHeld,
  seedAccounts,
  seedSession,
} from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

beforeEach(() => vi.mocked(restartApp).mockClear());

const listed = () => readAccounts()?.accounts.map((account) => account.storageKey);
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

async function renderHistory() {
  meAnswers(MEMBER);
  const app = renderApp('/p/atlas/historico');
  await screen.findByRole('heading', { level: 1, name: 'Histórico' });
  return app;
}

/** O que o `supabase-js` faz quando desiste da sessão, sem passar pelo "Sair". */
const sessionEnds = () => act(() => supabase.auth.signOut({ scope: 'local' }));

/** O que esta aba encontra depois que outra torna a segunda conta a atual. */
function switchInAnotherTab() {
  const list = readAccounts();
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify({ ...list, current: BIA.storageKey }));
}

describe('sessão que acaba sozinha', () => {
  it('com outra conta salva, retira a atual e recarrega no mesmo endereço', async () => {
    seedAccounts(ALEX, BIA);
    const app = await renderHistory();
    logoutAnswers(204);

    await sessionEnds();

    await waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
    // Sem endereço: o guard da página recarregada guarda o destino e leva ao login.
    expect(vi.mocked(restartApp).mock.calls[0]).toEqual([]);
    expect(app.path()).toBe('/p/atlas/historico');
    expect(listed()).toEqual([BIA.storageKey]);
    expect(readAccounts()?.current).toMatch(/^env\.auth\.[0-9a-f]{32}$/);
    expect(readAccounts()?.current).not.toBe(BIA.storageKey);
    expect(localStorage.getItem(BIA.storageKey)).not.toBeNull();
  });

  it('recusada pela API, a conta também sai da lista', async () => {
    seedAccounts(ALEX, BIA);
    logoutAnswers(204);
    meAnswers({ code: 'UNAUTHENTICATED', message: 'Sessão inválida.' }, 401);

    renderApp('/p/atlas/historico');

    await waitFor(() => expect(restartApp).toHaveBeenCalled());
    expect(vi.mocked(restartApp).mock.calls[0]).toEqual([]);
    expect(listed()).toEqual([BIA.storageKey]);
  });

  it('na única conta, leva ao login sem recarregar', async () => {
    seedSession();
    const app = await renderHistory();
    expect(listed()).toEqual(['env.auth']);
    logoutAnswers(204);

    await sessionEnds();

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(listed()).toEqual([]);
    expect(readAccounts()?.current).toBe('env.auth');
    expect(readReturnPath()).toBe('/p/atlas/historico');
    expect(restartApp).not.toHaveBeenCalled();
  });
});

describe('destino depois de sair', () => {
  it('quem entra volta a ter o destino guardado quando a sessão acaba', async () => {
    seedSession();
    // O que fica na aba quando a página recarrega por causa de uma troca ou de um "Sair".
    forgetReturnPath();
    const app = await renderHistory();
    logoutAnswers(204);

    await sessionEnds();

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(readReturnPath()).toBe('/p/atlas/historico');
  });

  it('terminada a saída, uma nova carga volta a guardar o endereço', async () => {
    seedSession();
    const app = await renderHistory();
    logoutAnswers(204);
    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));
    await waitFor(() => expect(app.path()).toBe('/login'));
    await pause();
    cleanup();

    renderApp('/p/vega');

    await waitFor(() => expect(readReturnPath()).toBe('/p/vega'));
  });
});

describe('outras abas', () => {
  const storageChanged = (key: string) =>
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key }));
    });

  it('troca em outra aba apaga o destino e recarrega em /', async () => {
    seedAccounts(ALEX, BIA);
    await renderHistory();
    saveReturnPath('/p/atlas/historico');

    switchInAnotherTab();
    await storageChanged(ACCOUNTS_KEY);

    expect(restartApp).toHaveBeenCalledWith('/');
    expect(readReturnPath()).toBe('/');
  });

  it('só a mudança da conta atual recarrega', async () => {
    seedAccounts(ALEX, BIA);
    await renderHistory();

    // A lista mudou, mas a atual é a mesma; e outra chave do armazenamento não interessa.
    await storageChanged(ACCOUNTS_KEY);
    switchInAnotherTab();
    await storageChanged('env.tema');

    expect(restartApp).not.toHaveBeenCalled();
  });

  it('aba desatualizada ignora o SIGNED_OUT', async () => {
    seedAccounts(ALEX, BIA);
    const app = await renderHistory();
    logoutAnswers(204);
    switchInAnotherTab();
    const before = localStorage.getItem(ACCOUNTS_KEY);

    await sessionEnds();
    await pause();

    expect(app.path()).toBe('/p/atlas/historico');
    expect(screen.getByRole('heading', { level: 1, name: 'Histórico' })).toBeInTheDocument();
    expect(localStorage.getItem(ACCOUNTS_KEY)).toBe(before);
    expect(restartApp).not.toHaveBeenCalled();
  });
});

describe('sair', () => {
  type App = ReturnType<typeof renderApp>;

  async function signOutFromMenu(app: App) {
    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));
  }

  const loginTitle = () => screen.queryByRole('heading', { level: 1, name: 'Entrar no .env' });

  it('com outra conta, encerra só a atual e a tela de login não aparece', async () => {
    seedAccounts(ALEX, BIA);
    const app = await renderHistory();
    const logouts = logoutAnswers(204);

    await signOutFromMenu(app);

    await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
    await pause();
    expect(logouts).toEqual(['local']);
    expect(listed()).toEqual([BIA.storageKey]);
    expect(readAccounts()?.current).toBe(BIA.storageKey);
    expect(app.path()).toBe('/p/atlas/historico');
    expect(loginTitle()).not.toBeInTheDocument();
    expect(restartApp).toHaveBeenCalledTimes(1);
  });

  it('na única conta, vai ao login sem recarregar', async () => {
    seedSession();
    const app = await renderHistory();
    logoutAnswers(204);

    await signOutFromMenu(app);

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(listed()).toEqual([]);
    expect(readReturnPath()).toBe('/');
    expect(restartApp).not.toHaveBeenCalled();
  });

  const UNAVAILABLE = { code: 'INTERNAL', message: 'Erro interno.' };

  it.each([
    ['sem permissão', EMAIL_UNVERIFIED, 200, 'O Google não confirmou este e-mail'],
    ['escolha', NO_TEAM, 200, 'Você ainda não faz parte de uma equipe'],
    ['escolha sem criar', NO_TEAM_CLOSED, 200, 'Você ainda não faz parte de uma equipe'],
    ['erro de sessão', UNAVAILABLE, 500, undefined],
  ])('Sair em %s volta à conta anterior', async (_, me, status, title) => {
    seedAccounts(ALEX, BIA);
    const logouts = logoutAnswers(204);
    meAnswers(me, status);
    const app = renderApp('/');
    if (title) await screen.findByRole('heading', { level: 1, name: title });

    await app.user.click(await screen.findByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
    expect(logouts).toEqual(['local']);
    expect(readAccounts()?.current).toBe(BIA.storageKey);
    expect(listed()).toEqual([BIA.storageKey]);
    expect(loginTitle()).not.toBeInTheDocument();
  });
});

describe('enquanto sai', () => {
  const UNAVAILABLE = { code: 'INTERNAL', message: 'Erro interno.' };

  it.each([
    ['sem permissão', EMAIL_UNVERIFIED, 200, 'O Google não confirmou este e-mail'],
    ['escolha', NO_TEAM, 200, 'Você ainda não faz parte de uma equipe'],
    ['escolha sem criar', NO_TEAM_CLOSED, 200, 'Você ainda não faz parte de uma equipe'],
    ['erro de sessão', UNAVAILABLE, 500, undefined],
  ])('em %s, mostra o andamento e ignora o clique repetido', async (_, me, status, title) => {
    seedAccounts(ALEX, BIA);
    const logout = logoutHeld();
    meAnswers(me, status);
    const app = renderApp('/');
    if (title) await screen.findByRole('heading', { level: 1, name: title });
    const button = await screen.findByRole('button', { name: 'Sair' });
    expect(screen.queryByText('Saindo…')).not.toBeInTheDocument();
    // A região existe antes de ter texto, para o leitor de tela anunciar.
    const regions = screen.getAllByRole('status');

    await app.user.click(button);

    const progress = screen.getByText('Saindo…');
    expect(progress).toHaveAttribute('role', 'status');
    expect(regions).toContain(progress);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    await app.user.click(button);
    await app.user.keyboard('{Enter}');

    logout.release();
    await waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
    expect(logout.scopes).toEqual(['local']);
    expect(screen.getByText('Saindo…')).toBeInTheDocument();
  });

  it('uma página aberta no meio da saída não mostra erro falso nem pede sem token', async () => {
    seedAccounts(ALEX, BIA);
    const app = await renderHistory();
    const logout = logoutHeld();
    const tokens: Array<string | null> = [];
    server.use(
      http.get(MEMBERS_URL, ({ request }) => {
        tokens.push(request.headers.get('Authorization'));
        return HttpResponse.json(
          { code: 'UNAUTHENTICATED', message: 'Sessão inválida.' },
          { status: 401 },
        );
      }),
    );
    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));
    // A cópia local já foi apagada; falta o servidor responder.
    await waitFor(() => expect(localStorage.getItem('env.auth')).toBeNull());

    // O menu fica aberto durante a saída; fechado, a navegação é pelo grupo Equipe.
    await app.user.keyboard('{Escape}');
    await app.user.click(screen.getByRole('button', { name: 'Acme' }));
    await app.user.click(screen.getByRole('link', { name: 'Membros' }));
    await screen.findByRole('heading', { level: 1, name: 'Membros' });
    await pause();

    expect(tokens).toEqual([]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    logout.release();
    await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a mudança da própria saída em outra aba não interrompe esta', async () => {
    seedAccounts(ALEX, BIA);
    await renderHistory();
    const logout = logoutHeld();
    const exit = signOutCurrent();

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: ACCOUNTS_KEY }));
    });

    expect(restartApp).not.toHaveBeenCalled();
    logout.release();
    await act(() => exit);
    expect(restartApp).toHaveBeenCalledTimes(1);
  });
});
