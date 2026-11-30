// "Adicionar conta" em que a troca do código pela sessão falha, sem `error` no endereço. Arquivo
// próprio: o cliente lê o endereço ao ser criado.
import { waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  ALEX,
  exchangeAnswers,
  NEW_KEY,
  seedAccounts,
  seedPendingAccount,
} from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?code=codigo-recusado';

let appModule: typeof import('../../test/renderApp');
let before: string | null;

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedAccounts(ALEX);
  before = localStorage.getItem('env.contas');
  seedPendingAccount();
  exchangeAnswers(400);
  appModule = await import('../../test/renderApp');
}, 30_000);

it('falha na troca do código volta à anterior com aviso', async () => {
  const app = appModule.renderApp(RETURN);

  const { restartApp } = await import('../../lib/navigation');
  await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
  expect(restartApp).toHaveBeenCalledTimes(1);
  // A tela espera a recarga: nada de piscar o login.
  expect(app.path()).toBe('/auth/callback');
  expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
  expect(sessionStorage.getItem('env.conta-falhou')).not.toBeNull();
  expect(localStorage.getItem(NEW_KEY)).toBeNull();
  expect(localStorage.getItem(`${NEW_KEY}-code-verifier`)).toBeNull();
  expect(localStorage.getItem('env.auth')).not.toBeNull();
  expect(localStorage.getItem('env.contas')).toBe(before);
});
