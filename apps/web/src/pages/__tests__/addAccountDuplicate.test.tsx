// "Adicionar conta" escolhendo no Google uma conta que já está salva. Arquivo próprio: o cliente
// lê o endereço ao ser criado.
import { screen, waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  ALEX,
  BIA,
  exchangeAnswers,
  fakeSession,
  logoutAnswers,
  NEW_KEY,
  seedAccounts,
  seedPendingAccount,
} from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?code=codigo-da-conta-nova';

let appModule: typeof import('../../test/renderApp');
let logouts: Array<string | null>;

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedAccounts(BIA, ALEX);
  seedPendingAccount();
  exchangeAnswers(fakeSession({ ...ALEX, accessToken: 'token-alex-novo' }));
  logouts = logoutAnswers(204);
  appModule = await import('../../test/renderApp');
}, 30_000);

it('conta repetida fica uma vez, com a sessão nova', async () => {
  appModule.meAnswers(appModule.MEMBER);

  appModule.renderApp(RETURN);

  expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
  await waitFor(() => expect(localStorage.getItem('env.auth')).toBeNull());
  const { readAccounts } = await import('../../lib/accounts');
  expect(readAccounts()?.current).toBe(NEW_KEY);
  expect(readAccounts()?.accounts.map((account) => account.storageKey)).toEqual([
    BIA.storageKey,
    NEW_KEY,
  ]);
  expect(localStorage.getItem(NEW_KEY)).toContain('token-alex-novo');
  await waitFor(() => expect(logouts).toEqual(['local']));
});
