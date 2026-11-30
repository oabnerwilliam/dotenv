// Duas abas adicionando contas ao mesmo tempo: a que volta depois já não tem lugar. Arquivo
// próprio: o cliente lê o endereço ao ser criado.
import { waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  ALEX,
  BIA,
  CAIO,
  DAVI,
  ELISA,
  exchangeAnswers,
  fakeSession,
  logoutAnswers,
  NEW_KEY,
  seedAccounts,
  seedPendingAccount,
} from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?code=codigo-da-sexta';

let appModule: typeof import('../../test/renderApp');
let logouts: Array<string | null>;
let before: string | null;

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedAccounts(ALEX, BIA, CAIO, DAVI, ELISA);
  before = localStorage.getItem('env.contas');
  seedPendingAccount();
  exchangeAnswers(fakeSession({ userId: 'user-fabio', accessToken: 'token-fabio' }));
  logouts = logoutAnswers(204);
  appModule = await import('../../test/renderApp');
}, 30_000);

it('a sexta conta é encerrada, e a página volta à anterior com aviso', async () => {
  const app = appModule.renderApp(RETURN);

  const { restartApp } = await import('../../lib/navigation');
  await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
  expect(restartApp).toHaveBeenCalledTimes(1);
  expect(logouts).toEqual(['local']);
  // A sexta conta nunca chega a ser usada na tela.
  expect(app.path()).toBe('/auth/callback');
  expect(localStorage.getItem(NEW_KEY)).toBeNull();
  expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
  expect(sessionStorage.getItem('env.conta-falhou')).not.toBeNull();
  expect(localStorage.getItem('env.contas')).toBe(before);
  expect(localStorage.getItem(ELISA.storageKey)).not.toBeNull();
});
