import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import {
  ALEX,
  BIA,
  CAIO,
  logoutAnswers,
  seedAccounts,
  seedSession,
  SUPABASE_URL,
} from '../../test/session';
import { signOutAll, signOutCurrent, switchAccount } from '../accountActions';
import { readAccounts } from '../accounts';
import { restartApp } from '../navigation';
import { readReturnPath, resumeReturnPath, saveReturnPath } from '../returnPath';

// O jsdom não navega nem recarrega a página.
vi.mock('../navigation', () => ({ restartApp: vi.fn() }));

beforeEach(() => {
  vi.mocked(restartApp).mockClear();
  // "Sair" deixa de guardar destinos até a próxima carga: cada teste começa como uma.
  resumeReturnPath();
  saveReturnPath('/p/atlas/historico');
});

const listed = () => readAccounts()?.accounts.map((account) => account.storageKey);
const stored = (storageKey: string) => localStorage.getItem(storageKey);
const sessionKeys = () => Object.keys(localStorage).filter((key) => key.startsWith('env.auth'));

/** O logout do Supabase, anotando como estava a lista quando cada pedido chegou. */
function watchLogouts(status: 204 | 500 = 204) {
  const asked: Array<{
    scope: string | null;
    token: string | null;
    current: string | undefined;
    listed: string[] | undefined;
  }> = [];
  server.use(
    http.post(`${SUPABASE_URL}/auth/v1/logout`, ({ request }) => {
      asked.push({
        scope: new URL(request.url).searchParams.get('scope'),
        token: request.headers.get('Authorization'),
        current: readAccounts()?.current,
        listed: listed(),
      });
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json({ message: 'falhou' }, { status });
    }),
  );
  return asked;
}

describe('trocar de conta', () => {
  it('trocar define a atual, apaga o destino e recarrega em /', () => {
    seedAccounts(ALEX, BIA);
    const logouts = watchLogouts();

    switchAccount(BIA.storageKey);

    expect(readAccounts()?.current).toBe(BIA.storageKey);
    expect(readAccounts()?.accounts[1]?.lastUsedAt).toBeGreaterThan(BIA.lastUsedAt);
    expect(readReturnPath()).toBe('/');
    // O guard ainda vê a tela antiga até a página recarregar: não pode guardar o destino dela.
    saveReturnPath('/p/atlas');
    expect(readReturnPath()).toBe('/');
    expect(restartApp).toHaveBeenCalledWith('/');
    expect(logouts).toEqual([]);
    expect(stored('env.auth')).not.toBeNull();
    expect(stored(BIA.storageKey)).not.toBeNull();
  });

  it('escolher a conta da página não faz nada', () => {
    seedAccounts(ALEX, BIA);

    switchAccount('env.auth');

    expect(restartApp).not.toHaveBeenCalled();
    expect(readReturnPath()).toBe('/p/atlas/historico');
  });
});

describe('sair', () => {
  const alex = { ...ALEX, lastUsedAt: 3 };
  const bia = { ...BIA, lastUsedAt: 1 };
  const caio = { ...CAIO, lastUsedAt: 2 };

  it('com outra conta, encerra só a atual e passa à usada mais recentemente', async () => {
    seedAccounts(alex, bia, caio);
    const logouts = watchLogouts();

    await expect(signOutCurrent()).resolves.toBe(true);

    expect(logouts).toMatchObject([
      // A lista já aponta para a próxima antes do pedido: as outras abas seguem na hora.
      { scope: 'local', token: 'Bearer token-alex', current: caio.storageKey },
    ]);
    expect(stored('env.auth')).toBeNull();
    expect(stored(bia.storageKey)).not.toBeNull();
    expect(stored(caio.storageKey)).not.toBeNull();
    expect(listed()).toEqual([bia.storageKey, caio.storageKey]);
    expect(readAccounts()?.current).toBe(caio.storageKey);
    expect(readReturnPath()).toBe('/');
    expect(restartApp).toHaveBeenCalledWith('/');
  });

  it('na única conta, encerra sem recarregar e deixa a chave para o próximo login', async () => {
    seedAccounts(ALEX);
    const logouts = logoutAnswers(204);

    await expect(signOutCurrent()).resolves.toBe(false);

    expect(logouts).toEqual(['local']);
    expect(stored('env.auth')).toBeNull();
    expect(readAccounts()).toEqual({ current: 'env.auth', accounts: [] });
    expect(readReturnPath()).toBe('/');
    expect(restartApp).not.toHaveBeenCalled();
  });

  it('sem lista, encerra a sessão como antes', async () => {
    seedSession();
    const logouts = logoutAnswers(204);

    await expect(signOutCurrent()).resolves.toBe(false);

    expect(logouts).toEqual(['local']);
    expect(stored('env.auth')).toBeNull();
    expect(restartApp).not.toHaveBeenCalled();
  });
});

describe('sair de todas', () => {
  function seedThree() {
    seedAccounts(ALEX, BIA, CAIO);
    localStorage.setItem('env.auth-code-verifier', '"v"');
    localStorage.setItem(`${BIA.storageKey}-code-verifier`, '"v"');
    // Sobra de uma conta que nem está mais na lista.
    localStorage.setItem(`env.auth.${'d'.repeat(32)}`, '"v"');
  }

  const expectEmptied = () => {
    expect(sessionKeys()).toEqual([]);
    expect(listed()).toEqual([]);
    expect(readAccounts()?.current).toMatch(/^env\.auth\.[0-9a-f]{32}$/);
    expect([ALEX, BIA, CAIO].map((account) => account.storageKey)).not.toContain(
      readAccounts()?.current,
    );
    expect(readReturnPath()).toBe('/');
    expect(restartApp).toHaveBeenCalledWith('/login');
  };

  it('encerra cada sessão e vai ao login', async () => {
    seedThree();
    const logouts = watchLogouts();

    await signOutAll();

    expect(logouts.map(({ token }) => token).sort()).toEqual([
      'Bearer token-alex',
      'Bearer token-bia',
      'Bearer token-caio',
    ]);
    expect(logouts.every(({ scope }) => scope === 'local')).toBe(true);
    // Cada conta só sai da lista depois de encerrada: se a aba fechar no meio, o que sobrou
    // continua visível.
    for (const logout of logouts) {
      const who = logout.token?.replace('Bearer token-', '');
      const account = [ALEX, BIA, CAIO].find((one) => one.userId === `user-${who}`);
      expect(logout.listed).toContain(account?.storageKey);
      expect([ALEX, BIA, CAIO].map((one) => one.storageKey)).not.toContain(logout.current);
    }
    expectEmptied();
  });

  it('com o servidor falhando, limpa tudo', async () => {
    seedThree();
    const logouts = watchLogouts(500);

    await signOutAll();

    expect(logouts).toHaveLength(3);
    expectEmptied();
  });
});
