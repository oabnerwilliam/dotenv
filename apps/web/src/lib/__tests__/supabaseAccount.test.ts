// Um cliente por conta. A chave é escolhida quando o módulo é carregado, por isso a lista é
// preparada antes de importar, num arquivo só para este caso.
import { http, HttpResponse } from 'msw';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { fakeSession, logoutAnswers, logoutHeld, SUPABASE_URL } from '../../test/session';

const CURRENT = `env.auth.${'b'.repeat(32)}`;
const IDLE = `env.auth.${'c'.repeat(32)}`;

let client: typeof import('../supabase');

const session = (id: string) => fakeSession({ userId: `user-${id}`, accessToken: `token-${id}` });

function store(storageKey: string, id: string) {
  localStorage.setItem(storageKey, JSON.stringify(session(id)));
  localStorage.setItem(`${storageKey}-code-verifier`, '"verificador"');
}

beforeAll(async () => {
  localStorage.setItem('env.contas', JSON.stringify({ current: CURRENT, accounts: [] }));
  localStorage.setItem('env.auth', JSON.stringify(session('primeira')));
  localStorage.setItem(CURRENT, JSON.stringify(session('atual')));
  client = await import('../supabase');
  await client.supabase.auth.initialize();
});

afterEach(() => vi.restoreAllMocks());

describe('cliente da página', () => {
  it('o cliente usa a chave da conta atual', async () => {
    // O `afterEach` geral limpa o armazenamento: a sessão é gravada de novo.
    store(CURRENT, 'atual');
    store('env.auth', 'primeira');

    const { data } = await client.supabase.auth.getSession();

    expect(client.activeAccount).toEqual({ storageKey: CURRENT, adding: false });
    expect(data.session?.access_token).toBe('token-atual');
  });
});

describe('encerrar uma conta', () => {
  beforeEach(() => {
    store(CURRENT, 'atual');
    store(IDLE, 'parada');
  });

  const untouched = () => {
    expect(localStorage.getItem(CURRENT)).toContain('token-atual');
    expect(localStorage.getItem(`${CURRENT}-code-verifier`)).not.toBeNull();
  };

  const erased = (storageKey: string) => {
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(localStorage.getItem(`${storageKey}-code-verifier`)).toBeNull();
  };

  it('encerrar uma conta parada revoga no servidor e apaga só a chave dela', async () => {
    const asked: Array<{ scope: string | null; token: string | null }> = [];
    server.use(
      http.post(`${SUPABASE_URL}/auth/v1/logout`, ({ request }) => {
        asked.push({
          scope: new URL(request.url).searchParams.get('scope'),
          token: request.headers.get('Authorization'),
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await client.endStoredSession(IDLE);

    expect(asked).toEqual([{ scope: 'local', token: 'Bearer token-parada' }]);
    erased(IDLE);
    untouched();
  });

  it('com o servidor falhando, a cópia local da conta parada é apagada', async () => {
    const scopes = logoutAnswers(500);

    await client.endStoredSession(IDLE);

    expect(scopes).toEqual(['local']);
    erased(IDLE);
    untouched();
  });

  it('sem resposta do servidor, a cópia local sai antes e a espera tem prazo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const held = logoutHeld();

      const ending = client.endStoredSession(IDLE);
      await vi.waitFor(() => expect(held.scopes).toEqual(['local']));
      // O servidor ainda não respondeu e a sessão já não está no navegador.
      erased(IDLE);

      await vi.advanceTimersByTimeAsync(client.REVOKE_TIMEOUT_MS);
      await ending;
      untouched();
      held.release();
    } finally {
      vi.useRealTimers();
    }
  });

  it('com o signOut lançando, a cópia local da conta atual é apagada', async () => {
    vi.spyOn(client.supabase.auth, 'signOut').mockRejectedValue(new Error('falhou'));

    await client.endLocalSession();

    erased(CURRENT);
    expect(localStorage.getItem(IDLE)).not.toBeNull();
  });

  it('a chave da página é encerrada pelo cliente principal, sem criar outro', async () => {
    logoutAnswers(204);
    const signOut = vi.spyOn(client.supabase.auth, 'signOut');
    const warn = vi.spyOn(console, 'warn');

    await client.endStoredSession(CURRENT);

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(warn).not.toHaveBeenCalled();
    erased(CURRENT);
    expect(localStorage.getItem(IDLE)).not.toBeNull();
  });
});
