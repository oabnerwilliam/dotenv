import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import {
  ALEX,
  BIA,
  CAIO,
  DAVI,
  ELISA,
  logoutAnswers,
  logoutHeld,
  seedAccounts,
  seedSession,
  SUPABASE_URL,
} from '../../test/session';
import { addAccount, signOutAll, signOutCurrent, switchAccount } from '../accountActions';
import { hasAddFailure, markAddFailure, readAccounts } from '../accounts';
import { restartApp } from '../navigation';
import { readReturnPath, resumeReturnPath, saveReturnPath } from '../returnPath';
import { supabase } from '../supabase';
import { useAccountNotice } from '../useAccountNotice';
import { useSigningOut } from '../useSigningOut';

// O jsdom não navega nem recarrega a página.
vi.mock('../navigation', () => ({ restartApp: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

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

  it('com o servidor demorando, a conta já saiu do navegador e da lista', async () => {
    seedAccounts(ALEX);
    const held = logoutHeld();

    const leaving = signOutCurrent();
    // Espera o pedido chegar ao servidor: é o que acontece sem rede, e dura cerca de 30 s.
    await vi.waitFor(() => expect(held.scopes).toEqual(['local']));

    // Fechar a aba agora não deixaria nada salvo, e as outras abas já não listam a conta.
    expect(stored('env.auth')).toBeNull();
    expect(listed()).toEqual([]);

    held.release();
    await expect(leaving).resolves.toBe(false);
  });

  it('avisa as outras abas antes de encerrar, para não guardarem o endereço', async () => {
    seedAccounts(ALEX);
    const held = logoutHeld();

    const leaving = signOutCurrent();
    await vi.waitFor(() => expect(held.scopes).toEqual(['local']));

    expect(JSON.parse(localStorage.getItem('env.saiu') ?? 'null')).toMatchObject({
      scope: ALEX.storageKey,
    });
    held.release();
    await leaving;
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
    // A lista já está vazia quando os pedidos chegam: se a aba fechar no meio, nada fica salvo.
    for (const logout of logouts) {
      expect(logout.listed).toEqual([]);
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

describe('adicionar conta', () => {
  /** No protótipo: o cliente da conta nova é criado dentro da ação. */
  const prototype = () => Object.getPrototypeOf(supabase.auth) as typeof supabase.auth;

  /** Deixa o `supabase-js` montar o endereço de verdade, sem navegar, e o devolve. */
  function watchGoogle() {
    const urls: URL[] = [];
    const original = prototype().signInWithOAuth;
    vi.spyOn(prototype(), 'signInWithOAuth').mockImplementation(async function (
      this: typeof supabase.auth,
      credentials,
    ) {
      const { options } = credentials as { options?: object };
      const result = await original.call(this, {
        ...credentials,
        options: { ...options, skipBrowserRedirect: true },
      } as typeof credentials);
      if (result.data.url) urls.push(new URL(result.data.url));
      return result;
    });
    return urls;
  }

  const note = () => sessionStorage.getItem('env.conta-nova');
  const verifiers = () => Object.keys(localStorage).filter((key) => key.endsWith('-code-verifier'));

  it('adicionar vai ao Google com chave nova e escolha de conta', async () => {
    seedAccounts(ALEX);
    const before = stored('env.auth');
    markAddFailure();
    useAccountNotice.setState({ visible: true });
    const google = watchGoogle();

    await addAccount();

    expect(google).toHaveLength(1);
    expect(google[0]?.pathname).toBe('/auth/v1/authorize');
    expect(google[0]?.searchParams.get('provider')).toBe('google');
    expect(google[0]?.searchParams.get('prompt')).toBe('select_account');
    expect(google[0]?.searchParams.get('redirect_to')).toBe(
      `${window.location.origin}/auth/callback`,
    );
    expect(note()).toMatch(/^env\.auth\.[0-9a-f]{32}$/);
    expect(verifiers().filter((key) => key === `${note()}-code-verifier`)).toHaveLength(1);
    expect(stored('env.auth-code-verifier')).toBeNull();
    expect(stored('env.auth')).toBe(before);
    expect(readAccounts()?.current).toBe('env.auth');
    // O destino desta conta não passa para a nova, nem se a pessoa desistir.
    expect(readReturnPath()).toBe('/');
    saveReturnPath('/p/vega');
    expect(readReturnPath()).toBe('/p/vega');
    // Um aviso anterior some ao pedir de novo.
    expect(useAccountNotice.getState().visible).toBe(false);
    expect(hasAddFailure()).toBe(false);
  });

  it('no limite, adicionar não faz nada', async () => {
    seedAccounts(ALEX, BIA, CAIO, DAVI, ELISA);
    const google = watchGoogle();

    await addAccount();

    expect(google).toEqual([]);
    expect(note()).toBeNull();
    expect(readReturnPath()).toBe('/p/atlas/historico');
  });

  it('falha ao iniciar descarta a nota e mostra o aviso', async () => {
    seedAccounts(ALEX);
    vi.spyOn(prototype(), 'signInWithOAuth').mockImplementation(async function () {
      localStorage.setItem(`${note()}-code-verifier`, '"v"');
      return { data: { provider: 'google', url: null }, error: new Error('falhou') } as never;
    });

    await addAccount();

    expect(note()).toBeNull();
    expect(verifiers()).toEqual([]);
    expect(useAccountNotice.getState().visible).toBe(true);
    expect(stored('env.auth')).not.toBeNull();
  });

  it('sem poder anotar o login, não vai ao Google e mostra o aviso', async () => {
    seedAccounts(ALEX);
    const google = watchGoogle();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado');
    });

    await addAccount();

    expect(google).toEqual([]);
    expect(useAccountNotice.getState().visible).toBe(true);
  });
});

describe('aviso de falha', () => {
  it.each([
    ['trocar', async () => switchAccount(BIA.storageKey)],
    ['sair', async () => void (await signOutCurrent())],
    ['sair de todas', () => signOutAll()],
  ])('%s descarta a marca e o aviso', async (_, action) => {
    seedAccounts(ALEX, BIA);
    logoutAnswers(204);
    markAddFailure();
    useAccountNotice.setState({ visible: true });

    await action();

    expect(hasAddFailure()).toBe(false);
    expect(useAccountNotice.getState().visible).toBe(false);
  });
});

describe('saída em andamento', () => {
  const leaving = () => useSigningOut.getState().leaving;

  it('expõe o andamento, com as contas que havia ao começar', async () => {
    seedAccounts(ALEX, BIA);
    const logout = logoutHeld();

    const exit = signOutCurrent();

    expect(leaving()?.kind).toBe('current');
    expect(leaving()?.accounts.map((account) => account.storageKey)).toEqual([
      'env.auth',
      BIA.storageKey,
    ]);
    logout.release();
    await exit;
    // Com outra conta o app vai recarregar: nada volta a ficar ativo antes disso.
    expect(leaving()).not.toBeNull();
  });

  it('na única conta, o andamento termina junto com a saída', async () => {
    seedAccounts(ALEX);
    logoutAnswers(204);

    await signOutCurrent();

    expect(leaving()).toBeNull();
  });

  it('ignora outra saída, troca e conta nova até terminar', async () => {
    seedAccounts(ALEX, BIA, CAIO);
    const logout = logoutHeld();

    const exit = signOutCurrent();
    const current = readAccounts()?.current;
    const repeated = signOutCurrent();
    await signOutAll();
    switchAccount(BIA.storageKey);
    await addAccount();

    expect(readAccounts()?.current).toBe(current);
    expect(restartApp).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('env.conta-nova')).toBeNull();
    // Quem repetiu não tem o que fazer: a limpeza é da primeira chamada.
    await expect(repeated).resolves.toBe(true);
    logout.release();
    await exit;
    expect(logout.scopes).toEqual(['local']);
    expect(restartApp).toHaveBeenCalledTimes(1);
  });

  it('sair de todas em andamento ignora o pedido de sair', async () => {
    seedAccounts(ALEX, BIA);
    const logout = logoutHeld();

    const exit = signOutAll();
    await signOutCurrent();

    expect(leaving()?.kind).toBe('all');
    logout.release();
    await exit;
    expect(logout.scopes).toHaveLength(2);
    expect(restartApp).toHaveBeenCalledTimes(1);
  });

  it('outra aba mudou a conta durante a saída da única: recomeça ao terminar', async () => {
    seedAccounts(ALEX);
    const logout = logoutHeld();

    const exit = signOutCurrent();
    localStorage.setItem(
      'env.contas',
      JSON.stringify({ ...readAccounts(), current: BIA.storageKey }),
    );
    logout.release();

    await expect(exit).resolves.toBe(true);
    expect(restartApp).toHaveBeenCalledWith('/');
    expect(leaving()).not.toBeNull();
  });
});
