// A volta do Google de "Adicionar conta". Como em `pkceReturn`, o cliente lê o endereço ao ser
// criado: tudo é preparado antes de importar o app, num arquivo só para este caso.
import { screen, waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  ALEX,
  BIA,
  exchangeAnswers,
  fakeSession,
  NEW_KEY,
  seedAccounts,
  seedPendingAccount,
} from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?code=codigo-da-conta-nova';

let appModule: typeof import('../../test/renderApp');
let sent: unknown[];

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedAccounts(ALEX);
  seedPendingAccount();
  // Um destino que tenha sobrado é da conta anterior.
  sessionStorage.setItem('env.destino', '/p/atlas/historico');
  sent = exchangeAnswers(fakeSession(BIA));
  appModule = await import('../../test/renderApp');
}, 30_000);

it('a conta nova vira a atual, em /', async () => {
  appModule.meAnswers(appModule.MEMBER);

  const app = appModule.renderApp(RETURN);

  expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
  // O `/` de quem é membro leva ao projeto padrão.
  await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  expect(sent).toEqual([
    { auth_code: 'codigo-da-conta-nova', code_verifier: 'verificador-da-conta-nova' },
  ]);
  const { readAccounts } = await import('../../lib/accounts');
  const { restartApp } = await import('../../lib/navigation');
  expect(readAccounts()?.current).toBe(NEW_KEY);
  expect(readAccounts()?.accounts.map((account) => account.id)).toEqual(['user-alex', 'user-bia']);
  expect(localStorage.getItem('env.auth')).not.toBeNull();
  expect(localStorage.getItem(NEW_KEY)).toContain('token-bia');
  expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(restartApp).not.toHaveBeenCalled();
});
