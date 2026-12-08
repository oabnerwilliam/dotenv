import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeSession } from '../../test/session';
import {
  ACCOUNTS_KEY,
  bootAccount,
  clearAddFailure,
  clearAllStoredSessions,
  clearStoredSession,
  discardPendingAccount,
  hasAddFailure,
  hasAuthError,
  isStaleAccount,
  markAddFailure,
  MAX_ACCOUNTS,
  newAccountKey,
  nextAccount,
  orphanSessionKeys,
  readAccounts,
  rememberAccount,
  removeAccount,
  savedAccounts,
  savePendingAccount,
  setCurrentAccount,
} from '../accounts';

const key = (letter: string) => `env.auth.${letter.repeat(32)}`;
const SECOND = key('b');
const THIRD = key('c');

const PENDING = 'env.conta-nova';
const FAILED = 'env.conta-falhou';

const person = (id: string) => ({
  id,
  email: `${id}@acme.example`,
  user_metadata: { full_name: `Pessoa ${id}` },
});

/** Entra numa conta como o app faria: guarda a sessão na chave e registra na lista. */
function signIn(storageKey: string, id: string, { adding = false } = {}) {
  localStorage.setItem(storageKey, JSON.stringify(fakeSession({ userId: id })));
  return rememberAccount(storageKey, person(id), { adding });
}

const listedKeys = () => readAccounts()?.accounts.map((account) => account.storageKey);

const at = (time: number) => vi.spyOn(Date, 'now').mockReturnValue(time);

const url = (path: string) => new URL(path, 'http://localhost:5173');

afterEach(() => vi.restoreAllMocks());

describe('registro das contas', () => {
  it('sem lista, a sessão existente entra como a conta atual', () => {
    at(1000);

    const result = signIn('env.auth', 'ana');

    expect(result).toEqual({ accepted: true, retired: [] });
    expect(readAccounts()).toEqual({
      current: 'env.auth',
      accounts: [
        {
          storageKey: 'env.auth',
          id: 'ana',
          name: 'Pessoa ana',
          email: 'ana@acme.example',
          lastUsedAt: 1000,
        },
      ],
    });
  });

  it('a lista nunca guarda token', () => {
    const session = fakeSession({ userId: 'ana', accessToken: 'token-secreto' });

    rememberAccount('env.auth', { ...session.user, ...session }, { adding: false });

    const text = localStorage.getItem(ACCOUNTS_KEY);
    expect(text).toContain('ana');
    expect(text).not.toMatch(/access_token|refresh_token|token-secreto|refresh-ana/);
  });

  it.each([
    [{ full_name: 'Ana Souza', name: 'Ana' }, 'Ana Souza'],
    [{ name: 'Ana' }, 'Ana'],
    [{ full_name: '', name: 42 }, 'ana@acme.example'],
    [undefined, 'ana@acme.example'],
  ])('usa full_name, depois name, depois o e-mail (%o)', (metadata, name) => {
    rememberAccount(
      'env.auth',
      { id: 'ana', email: 'ana@acme.example', user_metadata: metadata },
      { adding: false },
    );

    expect(readAccounts()?.accounts[0]?.name).toBe(name);
  });

  it('o mesmo aviso de novo não muda a ordem nem a hora de uso', () => {
    at(1000);
    signIn('env.auth', 'ana');
    at(2000);

    signIn('env.auth', 'ana');

    expect(readAccounts()?.accounts).toMatchObject([{ id: 'ana', lastUsedAt: 1000 }]);
  });

  it('a conta adicionada vira a atual e a nota do login some', () => {
    signIn('env.auth', 'ana');
    sessionStorage.setItem(PENDING, SECOND);

    signIn(SECOND, 'bia', { adding: true });

    expect(readAccounts()?.current).toBe(SECOND);
    expect(listedKeys()).toEqual(['env.auth', SECOND]);
    expect(sessionStorage.getItem(PENDING)).toBeNull();
  });

  it('mesmo id em outra chave não duplica e devolve a chave antiga', () => {
    signIn('env.auth', 'ana');
    signIn(SECOND, 'bia', { adding: true });

    const result = signIn(THIRD, 'ana', { adding: true });

    expect(result).toEqual({ accepted: true, retired: ['env.auth'] });
    expect(listedKeys()).toEqual([SECOND, THIRD]);
    expect(readAccounts()?.current).toBe(THIRD);
  });

  it('mesma chave com outra pessoa substitui a entrada', () => {
    signIn('env.auth', 'ana');

    signIn('env.auth', 'bia');

    expect(readAccounts()?.accounts).toMatchObject([{ storageKey: 'env.auth', id: 'bia' }]);
  });

  it('a sexta conta é recusada; a repetida no limite é aceita', () => {
    signIn('env.auth', 'p1');
    for (const letter of ['2', '3', '4', '5']) signIn(key(letter), `p${letter}`, { adding: true });
    expect(listedKeys()).toHaveLength(MAX_ACCOUNTS);

    const sixth = signIn(key('6'), 'p6', { adding: true });

    expect(sixth).toEqual({ accepted: false, retired: [] });
    expect(listedKeys()).toHaveLength(MAX_ACCOUNTS);
    expect(readAccounts()?.current).toBe(key('5'));

    const repeated = signIn(key('7'), 'p2', { adding: true });

    expect(repeated).toEqual({ accepted: true, retired: [key('2')] });
    expect(listedKeys()).toHaveLength(MAX_ACCOUNTS);
    expect(readAccounts()?.current).toBe(key('7'));
  });

  it('entrada que perdeu a sessão sai da lista e não ocupa lugar', () => {
    signIn('env.auth', 'p1');
    for (const letter of ['2', '3', '4', '5']) signIn(key(letter), `p${letter}`, { adding: true });
    // A aba fechou no meio de um "Sair": a sessão já foi apagada, a entrada não.
    localStorage.removeItem(key('3'));

    expect(signIn(key('6'), 'p6', { adding: true })).toEqual({ accepted: true, retired: [] });
    expect(listedKeys()).toEqual(['env.auth', key('2'), key('4'), key('5'), key('6')]);
  });

  it('aba de outra conta não altera a lista', () => {
    signIn('env.auth', 'ana');
    signIn(SECOND, 'bia', { adding: true });
    const before = localStorage.getItem(ACCOUNTS_KEY);

    // A aba antiga, ainda em `env.auth`, recebe mais um aviso da sessão dela.
    const result = rememberAccount('env.auth', person('carla'), { adding: false });

    expect(result).toEqual({ accepted: true, retired: [] });
    expect(localStorage.getItem(ACCOUNTS_KEY)).toBe(before);
  });
});

describe('escolha e remoção', () => {
  function threeAccounts() {
    at(1000);
    signIn('env.auth', 'ana');
    at(2000);
    signIn(SECOND, 'bia', { adding: true });
    at(3000);
    signIn(THIRD, 'carla', { adding: true });
  }

  it('a próxima é a usada mais recentemente e com sessão guardada', () => {
    threeAccounts();
    expect(nextAccount(THIRD)?.storageKey).toBe(SECOND);

    at(4000);
    setCurrentAccount('env.auth');
    expect(nextAccount(THIRD)?.storageKey).toBe('env.auth');

    localStorage.removeItem('env.auth');
    expect(nextAccount(THIRD)?.storageKey).toBe(SECOND);
    localStorage.removeItem(SECOND);
    expect(nextAccount(THIRD)).toBeUndefined();
  });

  it('as contas salvas são as com sessão guardada e a atual, na ordem de entrada', () => {
    threeAccounts();
    setCurrentAccount(SECOND);
    localStorage.removeItem('env.auth');
    localStorage.removeItem(SECOND);

    expect(savedAccounts().map((account) => account.id)).toEqual(['bia', 'carla']);
  });

  it('definir a atual com uma chave fora da lista não inventa conta', () => {
    threeAccounts();

    setCurrentAccount(key('d'));

    expect(readAccounts()?.current).toBe(key('d'));
    expect(listedKeys()).toEqual(['env.auth', SECOND, THIRD]);
  });

  it('sem lista, definir a atual e remover não criam nada', () => {
    setCurrentAccount(SECOND);
    removeAccount('env.auth');

    expect(localStorage.getItem(ACCOUNTS_KEY)).toBeNull();
    expect(savedAccounts()).toEqual([]);
  });

  it('remover tira só a conta pedida', () => {
    threeAccounts();

    removeAccount(SECOND);

    expect(listedKeys()).toEqual(['env.auth', THIRD]);
    expect(readAccounts()?.current).toBe(THIRD);
  });

  it('a aba está desatualizada quando a lista aponta para outra chave e ela não está adicionando', () => {
    expect(isStaleAccount({ storageKey: 'env.auth', adding: false })).toBe(false);

    signIn('env.auth', 'ana');
    expect(isStaleAccount({ storageKey: 'env.auth', adding: false })).toBe(false);
    expect(isStaleAccount({ storageKey: SECOND, adding: false })).toBe(true);
    expect(isStaleAccount({ storageKey: SECOND, adding: true })).toBe(false);
  });
});

describe('chaves e sessões guardadas', () => {
  it('a chave nova tem o formato próprio e não se repete', () => {
    const first = newAccountKey();

    expect(first).toMatch(/^env\.auth\.[0-9a-f]{32}$/);
    expect(newAccountKey()).not.toBe(first);
  });

  const EVERY_KEY = [
    'env.auth',
    'env.auth-code-verifier',
    'env.auth-flows-code-verifier',
    SECOND,
    `${SECOND}-code-verifier`,
    `${SECOND}-flow-abc-code-verifier`,
    ACCOUNTS_KEY,
    'outra.coisa',
  ];

  const seedEveryKey = () => EVERY_KEY.forEach((name) => localStorage.setItem(name, '"x"'));
  const remaining = () => EVERY_KEY.filter((name) => localStorage.getItem(name) !== null);

  it('apagar uma chave leva os verificadores e não as outras contas', () => {
    seedEveryKey();

    clearStoredSession('env.auth');

    expect(remaining()).toEqual(EVERY_KEY.slice(3));

    clearStoredSession(SECOND);

    expect(remaining()).toEqual([ACCOUNTS_KEY, 'outra.coisa']);
  });

  it('apagar todas as sessões preserva a lista e o resto', () => {
    seedEveryKey();

    clearAllStoredSessions();

    expect(remaining()).toEqual([ACCOUNTS_KEY, 'outra.coisa']);
  });

  it.each([
    ['JSON ruim', '{"current":'],
    ['formato errado', JSON.stringify({ current: 'outra-chave', accounts: [] })],
    ['conta incompleta', JSON.stringify({ current: SECOND, accounts: [{ storageKey: SECOND }] })],
  ])('lista ilegível vira ausente e as sessões extras são apagadas (%s)', (_, text) => {
    localStorage.setItem(ACCOUNTS_KEY, text);
    localStorage.setItem('env.auth', '"sessão"');
    localStorage.setItem(SECOND, '"sessão"');
    localStorage.setItem(`${SECOND}-code-verifier`, '"v"');

    expect(readAccounts()).toBeNull();
    expect(bootAccount(url('/'))).toEqual({ storageKey: 'env.auth', adding: false });

    expect(localStorage.getItem(ACCOUNTS_KEY)).toBeNull();
    expect(localStorage.getItem('env.auth')).not.toBeNull();
    expect(localStorage.getItem(SECOND)).toBeNull();
    expect(localStorage.getItem(`${SECOND}-code-verifier`)).toBeNull();
  });

  it('armazenamento bloqueado não lança', () => {
    const blocked = () => {
      throw new DOMException('bloqueado', 'SecurityError');
    };
    for (const method of ['getItem', 'setItem', 'removeItem', 'key'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(blocked);
    }

    expect(bootAccount(url('/auth/callback?code=x'))).toEqual({
      storageKey: 'env.auth',
      adding: false,
    });
    expect(rememberAccount('env.auth', person('ana'), { adding: false })).toEqual({
      accepted: true,
      retired: [],
    });
    expect(readAccounts()).toBeNull();
    expect(savedAccounts()).toEqual([]);
    expect(nextAccount('env.auth')).toBeUndefined();
    expect(isStaleAccount({ storageKey: 'env.auth', adding: false })).toBe(false);
    expect(() => {
      setCurrentAccount(SECOND);
      removeAccount(SECOND);
      clearStoredSession(SECOND);
      clearAllStoredSessions();
      discardPendingAccount();
    }).not.toThrow();
  });
});

describe('bootAccount', () => {
  /** Uma conta em uso e o login de outra em andamento nesta aba. */
  function seedPending() {
    signIn(THIRD, 'ana');
    sessionStorage.setItem(PENDING, SECOND);
    localStorage.setItem(`${SECOND}-code-verifier`, '"verificador"');
  }

  it('no retorno com code, usa a chave da nota', () => {
    seedPending();

    expect(bootAccount(url('/auth/callback?code=x'))).toEqual({ storageKey: SECOND, adding: true });

    expect(sessionStorage.getItem(PENDING)).toBe(SECOND);
    expect(localStorage.getItem(`${SECOND}-code-verifier`)).not.toBeNull();
  });

  it.each([
    '/auth/callback?error=access_denied',
    '/auth/callback#error=access_denied',
    '/auth/callback?code=x&error=server_error',
    '/?error=access_denied',
  ])('com error, descarta a nota, marca a falha e usa a atual (%s)', (path) => {
    seedPending();

    expect(bootAccount(url(path))).toEqual({ storageKey: THIRD, adding: false });

    expect(sessionStorage.getItem(PENDING)).toBeNull();
    expect(sessionStorage.getItem(FAILED)).not.toBeNull();
    expect(localStorage.getItem(`${SECOND}-code-verifier`)).toBeNull();
    expect(localStorage.getItem(THIRD)).not.toBeNull();
  });

  it.each(['/', '/login', '/auth/callback', '/p/atlas?code=x'])(
    'em outro endereço, descarta em silêncio e limpa o verificador (%s)',
    (path) => {
      seedPending();

      expect(bootAccount(url(path))).toEqual({ storageKey: THIRD, adding: false });

      expect(sessionStorage.getItem(PENDING)).toBeNull();
      expect(sessionStorage.getItem(FAILED)).toBeNull();
      expect(localStorage.getItem(`${SECOND}-code-verifier`)).toBeNull();
    },
  );

  it.each([
    ['/', 'env.auth'],
    ['/auth/callback?code=x', 'env.auth'],
    ['/auth/callback?error=access_denied', 'env.auth'],
  ])('sem nota e sem lista, usa a primeira chave (%s)', (path, storageKey) => {
    expect(bootAccount(url(path))).toEqual({ storageKey, adding: false });
    expect(sessionStorage.getItem(FAILED)).toBeNull();
  });

  it('sem nota, usa a conta atual da lista', () => {
    signIn(THIRD, 'ana');

    expect(bootAccount(url('/auth/callback?code=x'))).toEqual({ storageKey: THIRD, adding: false });
  });

  it('nota com chave inválida é ignorada', () => {
    sessionStorage.setItem(PENDING, 'outra-chave');

    expect(bootAccount(url('/auth/callback?code=x'))).toEqual({
      storageKey: 'env.auth',
      adding: false,
    });
  });

  it('descartar nunca apaga a sessão de uma conta que já está na lista', () => {
    signIn(THIRD, 'ana');
    sessionStorage.setItem(PENDING, THIRD);

    discardPendingAccount();

    expect(sessionStorage.getItem(PENDING)).toBeNull();
    expect(localStorage.getItem(THIRD)).not.toBeNull();
  });
});

describe('login em andamento e falha ao adicionar', () => {
  it('a nota do login em andamento é lida pela próxima carga', () => {
    savePendingAccount(SECOND);

    expect(bootAccount(url('/auth/callback?code=x'))).toEqual({ storageKey: SECOND, adding: true });
  });

  it('sem poder gravar a nota, o pedido falha', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado');
    });

    expect(() => savePendingAccount(SECOND)).toThrow('bloqueado');
  });

  it('a marca de falha é lida até ser apagada', () => {
    expect(hasAddFailure()).toBe(false);

    markAddFailure();

    expect(hasAddFailure()).toBe(true);
    expect(hasAddFailure()).toBe(true);
    clearAddFailure();
    expect(hasAddFailure()).toBe(false);
  });

  it('armazenamento bloqueado: a marca não lança', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('bloqueado');
      });
    }

    expect(() => {
      markAddFailure();
      clearAddFailure();
    }).not.toThrow();
    expect(hasAddFailure()).toBe(false);
  });

  it.each([
    ['/auth/callback?error=access_denied', true],
    ['/auth/callback#error=server_error', true],
    ['/auth/callback?code=x', false],
  ])('reconhece o erro do provedor em %s', (path, expected) => {
    expect(hasAuthError(url(path))).toBe(expected);
  });
});

describe('sessões fora da lista', () => {
  const session = (id: string) => JSON.stringify(fakeSession({ userId: id }));

  it('acha as sessões que nenhuma conta da lista nem a página atual reivindica', () => {
    signIn(SECOND, 'bia');
    localStorage.setItem('env.auth', session('alex'));
    localStorage.setItem(THIRD, session('caio'));
    localStorage.setItem(`${THIRD}-code-verifier`, '"verificador"');

    expect(orphanSessionKeys(SECOND).sort()).toEqual(['env.auth', THIRD]);
  });

  it('não conta a chave ativa, a da lista, verificadores sozinhos nem a lista', () => {
    signIn(SECOND, 'bia');
    signIn(THIRD, 'caio', { adding: true });
    // Login em andamento noutra aba: só o verificador, ainda sem sessão.
    localStorage.setItem(`${key('d')}-code-verifier`, '"verificador"');
    localStorage.setItem('outra-coisa', session('alex'));

    // A ativa fora da lista (ainda sendo registrada) também fica de fora.
    expect(orphanSessionKeys(key('e'))).toEqual([]);
    expect(orphanSessionKeys(SECOND)).toEqual([]);
  });

  it('sem lista legível, nada é sobra', () => {
    localStorage.setItem('env.auth', session('alex'));
    localStorage.setItem(THIRD, session('caio'));
    expect(orphanSessionKeys('env.auth')).toEqual([]);

    localStorage.setItem(ACCOUNTS_KEY, 'ilegível');
    expect(orphanSessionKeys('env.auth')).toEqual([]);
  });
});
