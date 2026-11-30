// "Adicionar conta" que falha quando a conta anterior já não tem sessão (saiu em outra aba, por
// exemplo): não há para onde voltar. Arquivo próprio: o cliente lê o endereço ao ser criado.
import { waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { exchangeAnswers, seedPendingAccount } from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?code=codigo-recusado';

let appModule: typeof import('../../test/renderApp');

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedPendingAccount();
  exchangeAnswers(400);
  appModule = await import('../../test/renderApp');
}, 30_000);

it('sem conta anterior, recarrega no retorno com erro, sem a marca do aviso', async () => {
  appModule.renderApp(RETURN);

  const { restartApp } = await import('../../lib/navigation');
  await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/auth/callback?error=add_account'));
  expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
  expect(sessionStorage.getItem('env.conta-falhou')).toBeNull();
});
