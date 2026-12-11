// Recarregar a página no meio de uma saída. A recarga é de verdade para o app: os módulos são
// importados de novo, e só o que está no armazenamento do navegador sobrevive.
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../../lib/supabase';
import { membersBackend } from '../../test/members';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { ALEX, BIA, logoutHeld, seedAccounts } from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const destination = () => sessionStorage.getItem('env.destino');
const loginTitle = () => screen.findByRole('heading', { level: 1, name: 'Entrar no .env' });

/** A mesma aba carregada de novo: o que estava só na memória se perde. */
async function reload(path: string) {
  cleanup();
  vi.resetModules();
  const fresh = await import('../../test/renderApp');
  return fresh.renderApp(path);
}

beforeEach(() => {
  meAnswers(MEMBER);
  membersBackend();
});

afterEach(() => vi.restoreAllMocks());

async function leaveFromMembers(action: 'Sair' | 'Sair de todas as contas') {
  const app = renderApp('/equipe/membros');
  await screen.findByRole('heading', { level: 1, name: 'Membros' });
  await app.user.click(screen.getByRole('button', { name: 'Equipe Acme' }));
  await app.user.click(await screen.findByRole('menuitem', { name: action }));
}

describe('recarregar no meio da saída', () => {
  it('em "Sair de todas as contas", o próximo login não herda o destino', async () => {
    seedAccounts(ALEX, BIA);
    const logout = logoutHeld();
    await leaveFromMembers('Sair de todas as contas');
    // As cópias locais já foram apagadas; falta o servidor responder.
    await waitFor(() => expect(localStorage.getItem(BIA.storageKey)).toBeNull());
    await waitFor(() => expect(localStorage.getItem('env.auth')).toBeNull());

    const page = await reload('/equipe/membros');

    await loginTitle();
    expect(page.path()).toBe('/login');
    expect(destination()).toBeNull();

    // Nem recarregando de novo, já no login.
    await reload('/login');
    await loginTitle();
    expect(destination()).toBeNull();
    // A saída da primeira página termina, para não segurar o próximo teste.
    logout.release();
    await supabase.auth.getSession();
  });

  it('em "Sair", antes de a tela ir ao login, o próximo login não herda o destino', async () => {
    seedAccounts(ALEX);
    // Sem rede e com o token vencido, o `signOut` demora a apagar a cópia local, e a tela
    // continua onde estava.
    vi.spyOn(supabase.auth, 'signOut').mockReturnValue(new Promise(() => {}));
    await leaveFromMembers('Sair');
    // O menu continua aberto, escondendo o resto do leitor de tela.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Membros', hidden: true }),
    ).toBeInTheDocument();
    // Na carga seguinte, a sessão já não vale.
    localStorage.removeItem('env.auth');

    const page = await reload('/equipe/membros');

    await loginTitle();
    expect(page.path()).toBe('/login');
    expect(destination()).toBeNull();
  });

  it('chegando ao login, um endereço aberto depois volta a ser guardado', async () => {
    seedAccounts(ALEX);
    vi.spyOn(supabase.auth, 'signOut').mockReturnValue(new Promise(() => {}));
    await leaveFromMembers('Sair');
    localStorage.removeItem('env.auth');
    await reload('/equipe/membros');
    await loginTitle();

    await reload('/p/vega');

    await loginTitle();
    await waitFor(() => expect(destination()).toBe('/p/vega'));
  });
});
