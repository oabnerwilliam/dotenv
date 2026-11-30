// A lista de contas pode ser lida, mas não gravada (armazenamento cheio, por exemplo). Recarregar
// repetiria a mesma situação para sempre: a página não pode entrar nesse laço.
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ACCOUNTS_KEY } from '../../lib/accounts';
import { restartApp } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { ALEX, BIA, logoutAnswers, seedAccounts } from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

it('sessão que acaba com a lista sem gravar leva ao login, sem recarregar em laço', async () => {
  seedAccounts(ALEX, BIA);
  meAnswers(MEMBER);
  const app = renderApp('/p/atlas/historico');
  await screen.findByRole('heading', { level: 1, name: 'Histórico' });
  logoutAnswers(204);
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === ACCOUNTS_KEY) throw new DOMException('cheio', 'QuotaExceededError');
    setItem.call(this, key, value);
  });

  await act(() => supabase.auth.signOut({ scope: 'local' }));

  await waitFor(() => expect(app.path()).toBe('/login'));
  expect(restartApp).not.toHaveBeenCalled();
  // A outra conta não é tocada.
  expect(localStorage.getItem(BIA.storageKey)).not.toBeNull();
});
