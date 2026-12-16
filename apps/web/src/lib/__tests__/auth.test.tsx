import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import {
  ALEX,
  BIA,
  fakeSession,
  logoutAnswers,
  seedAccounts,
  seedSession,
  storedSession,
  SUPABASE_URL,
} from '../../test/session';
import { readAccounts } from '../accounts';
import { readReturnPath, resumeReturnPath, saveReturnPath } from '../returnPath';
import {
  AuthProvider,
  ORPHAN_CONFIRM_DELAY_MS,
  ORPHAN_SWEEP_DELAY_MS,
  signInWithGoogle,
  useMe,
  useSession,
  useSignOut,
} from '../auth';
import { restartApp } from '../navigation';
import { supabase } from '../supabase';

// O jsdom não navega nem recarrega a página.
vi.mock('../navigation', () => ({ restartApp: vi.fn() }));

const ME_URL = 'http://localhost:3333/me';

function renderAuth() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  const view = renderHook(() => ({ session: useSession(), me: useMe(), signOut: useSignOut() }), {
    wrapper,
  });
  return { ...view, client };
}

/** `/me` responde com o e-mail de quem está no token. */
function meAnswers() {
  server.use(
    http.get(ME_URL, ({ request }) => {
      const isBia = request.headers.get('Authorization') === 'Bearer token-bia';
      const email = isBia ? 'bia@acme.example' : 'alex@acme.example';
      return HttpResponse.json({
        state: 'no_team',
        email,
        canCreateTeam: false,
        inviteCount: 0,
        joinRequest: null,
      });
    }),
  );
}

/** Entra com sessão guardada e espera o `/me`, deixando também um dado qualquer em cache. */
async function renderSignedIn() {
  seedSession();
  meAnswers();
  const view = renderAuth();
  await waitFor(() => expect(view.result.current.me.data).toBeDefined());
  view.client.setQueryData(['segredo'], 'dado do alex');
  return view;
}

beforeEach(() => vi.mocked(restartApp).mockClear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('signInWithGoogle', () => {
  it('Continuar com Google pede a escolha de conta e volta em /auth/callback', async () => {
    const signIn = vi
      .spyOn(supabase.auth, 'signInWithOAuth')
      .mockResolvedValue({ data: { provider: 'google', url: 'x' }, error: null });

    await signInWithGoogle();

    expect(signIn).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: 'select_account' },
      },
    });
  });

  it('falha quando o Supabase devolve erro', async () => {
    vi.spyOn(supabase.auth, 'signInWithOAuth').mockResolvedValue({
      data: { provider: 'google', url: null },
      error: new Error('sem conexão'),
    } as never);

    await expect(signInWithGoogle()).rejects.toThrow('sem conexão');
  });
});

describe('sessão', () => {
  it('começa carregando e, sem sessão, não consulta /me', async () => {
    const { result } = renderAuth();

    expect(result.current.session.status).toBe('loading');
    await waitFor(() => expect(result.current.session.status).toBe('signed_out'));
    expect(result.current.me.fetchStatus).toBe('idle');
  });

  it('com sessão guardada, entra e consulta /me', async () => {
    const { result } = await renderSignedIn();

    expect(result.current.session).toEqual({ status: 'signed_in', userId: 'user-alex' });
    expect(result.current.me.data).toEqual({
      state: 'no_team',
      email: 'alex@acme.example',
      canCreateTeam: false,
      inviteCount: 0,
      joinRequest: null,
    });
  });

  it.each([204, 500] as const)(
    'sair limpa o cache e a sessão deste navegador (Supabase responde %i)',
    async (status) => {
      const { result, client } = await renderSignedIn();
      const logouts = logoutAnswers(status);

      await act(() => result.current.signOut());

      expect(client.getQueryData(['segredo'])).toBeUndefined();
      expect(client.getQueryData(['me', 'user-alex'])).toBeUndefined();
      expect(storedSession()).toBeNull();
      await waitFor(() => expect(result.current.session.status).toBe('signed_out'));
      expect(logouts).toEqual(['local']);
    },
  );

  it('sair limpa o cache mesmo se o supabase-js lançar erro', async () => {
    const { result, client } = await renderSignedIn();
    vi.spyOn(supabase.auth, 'signOut').mockRejectedValue(new Error('falhou'));

    await act(() => result.current.signOut());

    expect(client.getQueryData(['segredo'])).toBeUndefined();
  });

  it('SIGNED_OUT vindo de fora (sessão expirada) também limpa o cache', async () => {
    const { result, client } = await renderSignedIn();
    logoutAnswers(204);

    // Sem passar pelo `useSignOut`: é o que acontece quando o supabase-js desiste da sessão.
    await act(() => supabase.auth.signOut({ scope: 'local' }));

    await waitFor(() => expect(result.current.session.status).toBe('signed_out'));
    expect(client.getQueryData(['segredo'])).toBeUndefined();
  });

  it('outra pessoa entrando em outra aba limpa o cache e consulta /me de novo', async () => {
    const { result, client } = await renderSignedIn();
    const other = fakeSession({ userId: 'user-bia', accessToken: 'token-bia' });
    localStorage.setItem('env.auth', JSON.stringify(other));

    // É por este canal que o supabase-js avisa as outras abas.
    const channel = new BroadcastChannel('env.auth');
    channel.postMessage({ event: 'SIGNED_IN', session: other });

    await waitFor(() =>
      expect(result.current.me.data).toEqual({
        state: 'no_team',
        email: 'bia@acme.example',
        canCreateTeam: false,
        inviteCount: 0,
        joinRequest: null,
      }),
    );
    expect(client.getQueryData(['segredo'])).toBeUndefined();
    channel.close();
  });

  it('o mesmo usuário avisado de novo mantém o cache', async () => {
    const { client } = await renderSignedIn();
    const seen = vi.fn();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') seen();
    });
    const channel = new BroadcastChannel('env.auth');

    channel.postMessage({ event: 'TOKEN_REFRESHED', session: fakeSession() });

    await waitFor(() => expect(seen).toHaveBeenCalled());
    expect(client.getQueryData(['segredo'])).toBe('dado do alex');
    data.subscription.unsubscribe();
    channel.close();
  });
});

const listed = () => readAccounts()?.accounts.map((account) => account.storageKey);

describe('contas salvas', () => {
  it('entrar registra a conta', async () => {
    await renderSignedIn();

    expect(readAccounts()).toMatchObject({
      current: 'env.auth',
      accounts: [
        {
          storageKey: 'env.auth',
          id: 'user-alex',
          name: 'alex@acme.example',
          email: 'alex@acme.example',
        },
      ],
    });
  });

  it('a mesma pessoa guardada em outra chave fica uma vez, e a sessão antiga é encerrada', async () => {
    const old = { ...ALEX, storageKey: BIA.storageKey, accessToken: 'token-antigo' };
    seedAccounts(old);
    localStorage.setItem('env.contas', JSON.stringify({ ...readAccounts(), current: 'env.auth' }));
    const logouts = logoutAnswers(204);

    await renderSignedIn();

    await waitFor(() => expect(localStorage.getItem(old.storageKey)).toBeNull());
    expect(logouts).toEqual(['local']);
    expect(listed()).toEqual(['env.auth']);
    expect(storedSession()).not.toBeNull();
  });

  it('sem rede, sessão guardada não é retirada', async () => {
    // Chave de renovação própria: o `supabase-js` lembra da falha por um minuto.
    const away = { ...ALEX, userId: 'user-sem-rede' };
    seedAccounts(away, BIA);
    const expired = { ...fakeSession(away), expires_at: Math.floor(Date.now() / 1000) - 60 };
    localStorage.setItem('env.auth', JSON.stringify(expired));
    let attempts = 0;
    server.use(
      http.post(`${SUPABASE_URL}/auth/v1/token`, () => {
        attempts += 1;
        return HttpResponse.error();
      }),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // O `supabase-js` insiste por cerca de 30 s antes de desistir.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });

    const { result } = renderAuth();
    for (let second = 0; second < 60 && result.current.session.status === 'loading'; second += 1) {
      await act(() => vi.advanceTimersByTimeAsync(1000));
    }

    expect(attempts).toBeGreaterThan(0);
    expect(result.current.session.status).toBe('signed_out');
    expect(storedSession()).not.toBeNull();
    expect(readAccounts()?.current).toBe('env.auth');
    expect(listed()).toEqual(['env.auth', BIA.storageKey]);
    expect(restartApp).not.toHaveBeenCalled();
  });

  it('conta que acabou com o app fechado também é retirada', async () => {
    seedAccounts(ALEX, BIA);
    localStorage.removeItem('env.auth');

    renderAuth();

    await waitFor(() => expect(restartApp).toHaveBeenCalled());
    expect(vi.mocked(restartApp).mock.calls[0]).toEqual([]);
    expect(listed()).toEqual([BIA.storageKey]);
    expect(readAccounts()?.current).not.toBe('env.auth');
    expect(localStorage.getItem(BIA.storageKey)).not.toBeNull();
  });

  it('aba que já abre desatualizada recarrega em /', async () => {
    // A lista mudou entre a escolha da chave e a montagem do app.
    seedAccounts(BIA, ALEX);

    renderAuth();

    await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/'));
    expect(listed()).toEqual([BIA.storageKey, 'env.auth']);
  });
});

describe('sessão guardada fora da lista', () => {
  const orphan = () => localStorage.getItem(BIA.storageKey);

  beforeEach(() => {
    seedAccounts(ALEX);
    localStorage.setItem(
      BIA.storageKey,
      JSON.stringify(fakeSession({ userId: 'user-bia', accessToken: 'token-bia' })),
    );
    meAnswers();
  });

  it('é revogada e apagada depois da espera, sem mexer na conta da lista', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const scopes = logoutAnswers(204);
    renderAuth();

    // Logo ao abrir, ainda não: outra aba pode estar registrando a conta.
    expect(orphan()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(ORPHAN_SWEEP_DELAY_MS);
    // Vista uma vez, ainda não é apagada: falta a segunda conferência.
    expect(orphan()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(ORPHAN_CONFIRM_DELAY_MS);

    await vi.waitFor(() => expect(orphan()).toBeNull());
    expect(scopes).toEqual(['local']);
    expect(localStorage.getItem(ALEX.storageKey)).not.toBeNull();
  });

  it('uma conta registrada durante a espera deixa de ser sobra', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const scopes = logoutAnswers(204);
    renderAuth();

    await vi.advanceTimersByTimeAsync(ORPHAN_SWEEP_DELAY_MS);
    // Entre as duas conferências, a outra aba termina o registro.
    seedAccounts(ALEX, BIA);
    await vi.advanceTimersByTimeAsync(ORPHAN_CONFIRM_DELAY_MS);

    expect(scopes).toEqual([]);
    expect(orphan()).not.toBeNull();
  });
});

describe('saída em outra aba', () => {
  afterEach(() => resumeReturnPath());

  it('uma aba que ficou na conta que saiu não guarda o endereço dela', async () => {
    await renderSignedIn();

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'env.saiu',
          newValue: JSON.stringify({ scope: 'env.auth', at: 1 }),
        }),
      );
    });
    // O guard de rota guardaria o endereço ao ver a sessão acabar.
    saveReturnPath('/p/atlas/historico');

    expect(readReturnPath()).toBe('/');
  });
});

describe('volta pelo cache do navegador', () => {
  const pageShow = (persisted: boolean) =>
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
    });

  it('voltar do Google pelo cache descarta o login em andamento', async () => {
    await renderSignedIn();
    sessionStorage.setItem('env.conta-nova', BIA.storageKey);
    localStorage.setItem(`${BIA.storageKey}-code-verifier`, '"verificador"');

    await pageShow(false);
    expect(sessionStorage.getItem('env.conta-nova')).toBe(BIA.storageKey);

    await pageShow(true);
    expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
    expect(localStorage.getItem(`${BIA.storageKey}-code-verifier`)).toBeNull();
    expect(storedSession()).not.toBeNull();
    expect(restartApp).not.toHaveBeenCalled();
  });

  it('se a conta mudou enquanto a página estava guardada, recarrega em /', async () => {
    await renderSignedIn();
    seedAccounts(BIA, ALEX);

    await pageShow(true);

    expect(restartApp).toHaveBeenCalledWith('/');
  });
});
