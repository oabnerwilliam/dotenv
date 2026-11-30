// Desistir no Google durante "Adicionar conta". A chave é decidida quando o app é carregado:
// por isso o endereço é preparado antes de importar, num arquivo só para este caso.
import { screen, waitFor } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { ALEX, NEW_KEY, seedAccounts, seedPendingAccount } from '../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../lib/navigation', () => ({ restartApp: vi.fn() }));

const RETURN = '/auth/callback?error=access_denied&error_description=Texto+do+invasor';

let appModule: typeof import('../../test/renderApp');

beforeAll(async () => {
  window.history.replaceState(null, '', RETURN);
  seedAccounts(ALEX);
  seedPendingAccount();
  appModule = await import('../../test/renderApp');
}, 30_000);

it('erro no retorno mantém a conta e avisa', async () => {
  appModule.meAnswers(appModule.MEMBER);

  const app = appModule.renderApp(RETURN);

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Não foi possível adicionar a conta');
  expect(alert).toHaveTextContent(
    'O login não foi concluído ou este navegador já tem 5 contas. As contas salvas continuam como estavam.',
  );
  await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  expect(document.body).not.toHaveTextContent(/invasor|access_denied/);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(localStorage.getItem('env.auth')).not.toBeNull();
  expect(localStorage.getItem(`${NEW_KEY}-code-verifier`)).toBeNull();
  expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
  expect(sessionStorage.getItem('env.conta-falhou')).toBeNull();
});
