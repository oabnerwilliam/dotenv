// As contas salvas neste navegador. Só armazenamento, sem `supabase-js`: ele precisa saber qual é
// a chave da conta atual antes de ser criado. A lista nunca guarda token: cada sessão fica na
// chave dela, aos cuidados do `supabase-js`.
//
// O navegador pode bloquear o armazenamento: nada aqui lança por isso, e sem lista o app funciona
// com uma conta só.
import { z } from 'zod';

export const ACCOUNTS_KEY = 'env.contas';
/** A chave da primeira conta. É a de antes da troca de conta: quem já estava logado continua. */
export const DEFAULT_KEY = 'env.auth';
export const MAX_ACCOUNTS = 5;

// No `sessionStorage`: valem só para a aba que foi ao Google.
const PENDING_KEY = 'env.conta-nova';
const FAILED_KEY = 'env.conta-falhou';

const storageKeySchema = z.string().regex(/^env\.auth(\.[0-9a-f]{32})?$/);

const accountSchema = z.object({
  storageKey: storageKeySchema,
  id: z.string(),
  name: z.string(),
  email: z.string(),
  lastUsedAt: z.number(),
});

const accountListSchema = z.object({
  /** A chave que as páginas usam. Pode ainda não ter conta na lista (depois de um "Sair"). */
  current: storageKeySchema,
  accounts: z.array(accountSchema),
});

export type Account = z.infer<typeof accountSchema>;
export type AccountList = z.infer<typeof accountListSchema>;

/** A conta desta página: a chave dela e se é um login de "Adicionar conta" ainda sem registro. */
export type ActiveAccount = { storageKey: string; adding: boolean };

/** O que se usa do usuário do Supabase para montar a entrada da lista. */
export type AccountUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

/** `null`: não há lista, ela está ilegível ou o armazenamento está bloqueado. */
export function readAccounts(): AccountList | null {
  try {
    const text = localStorage.getItem(ACCOUNTS_KEY);
    if (text === null) return null;
    const result = accountListSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function writeAccounts(list: AccountList): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // Sem lista, o app segue com uma conta só.
  }
}

export function hasStoredSession(storageKey: string): boolean {
  try {
    return localStorage.getItem(storageKey) !== null;
  } catch {
    return false;
  }
}

/** As contas que dá para usar (com sessão guardada, mais a atual), na ordem de entrada. */
export function savedAccounts(): Account[] {
  const list = readAccounts();
  if (!list) return [];
  return list.accounts.filter(
    ({ storageKey }) => storageKey === list.current || hasStoredSession(storageKey),
  );
}

/** Para onde ir ao sair: a usada mais recentemente que ainda tem sessão guardada. */
export function nextAccount(exceptKey: string): Account | undefined {
  return savedAccounts()
    .filter(({ storageKey }) => storageKey !== exceptKey && hasStoredSession(storageKey))
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)[0];
}

function displayName({ email, user_metadata }: AccountUser): string {
  const names = [user_metadata?.full_name, user_metadata?.name];
  const name = names.find((value) => typeof value === 'string' && value !== '');
  return typeof name === 'string' ? name : (email ?? '');
}

/**
 * Põe na lista a sessão da chave ativa. `accepted: false` quer dizer que não há lugar para mais
 * uma conta. `retired` são as chaves antigas da mesma pessoa, cujas sessões devem ser encerradas.
 */
export function rememberAccount(
  storageKey: string,
  user: AccountUser,
  { adding }: { adding: boolean },
): { accepted: boolean; retired: string[] } {
  const list = readAccounts();
  // Uma aba que ficou na conta anterior não mexe na lista.
  if (!adding && list && list.current !== storageKey) return { accepted: true, retired: [] };

  const accounts = list?.accounts ?? [];
  const samePerson = (account: Account) =>
    account.id === user.id && account.storageKey !== storageKey;
  const retired = accounts.filter(samePerson).map((account) => account.storageKey);
  // Entrada sem sessão (um "Sair" interrompido) não aparece no menu: não pode ocupar lugar.
  const kept = accounts.filter(
    (account) =>
      !samePerson(account) &&
      (account.storageKey === storageKey || hasStoredSession(account.storageKey)),
  );
  const index = kept.findIndex((account) => account.storageKey === storageKey);
  const known = kept[index];
  if (adding && !known && kept.length >= MAX_ACCOUNTS) return { accepted: false, retired: [] };

  const entry: Account = {
    storageKey,
    id: user.id,
    name: displayName(user),
    email: user.email ?? '',
    // Um aviso repetido (renovação do token, outra carga) não conta como novo uso.
    lastUsedAt: !adding && known?.id === user.id ? known.lastUsedAt : Date.now(),
  };
  if (known) kept[index] = entry;
  else kept.push(entry);

  writeAccounts({ current: storageKey, accounts: kept });
  if (adding) removePendingNote();
  return { accepted: true, retired };
}

/** Passa a ser a chave das próximas cargas. Se for uma conta salva, conta como uso dela. */
export function setCurrentAccount(storageKey: string): void {
  const list = readAccounts();
  if (!list) return;
  writeAccounts({
    current: storageKey,
    accounts: list.accounts.map((account) =>
      account.storageKey === storageKey ? { ...account, lastUsedAt: Date.now() } : account,
    ),
  });
}

/** Tira a conta da lista. A sessão guardada é apagada por quem chama. */
export function removeAccount(storageKey: string): void {
  const list = readAccounts();
  if (!list) return;
  writeAccounts({
    ...list,
    accounts: list.accounts.filter((account) => account.storageKey !== storageKey),
  });
}

/** Outra aba mudou a conta atual: esta página continua com a anterior. */
export function isStaleAccount({ storageKey, adding }: ActiveAccount): boolean {
  if (adding) return false;
  const list = readAccounts();
  return list !== null && list.current !== storageKey;
}

/**
 * Uma chave para uma conta nova, nunca reaproveitada. `getRandomValues` em vez de `randomUUID`,
 * que só existe em HTTPS.
 */
export function newAccountKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${DEFAULT_KEY}.${hex}`;
}

function removeStoredKeys(matches: (name: string) => boolean): void {
  try {
    // Os nomes são lidos antes: apagar durante a contagem pularia itens.
    const names = Array.from({ length: localStorage.length }, (_, index) =>
      localStorage.key(index),
    );
    for (const name of names) {
      if (name !== null && matches(name)) localStorage.removeItem(name);
    }
  } catch {
    // Armazenamento bloqueado: não há o que apagar.
  }
}

/** A sessão de uma chave e os verificadores PKCE dela (`<chave>-...`). */
export function clearStoredSession(storageKey: string): void {
  removeStoredKeys((name) => name === storageKey || name.startsWith(`${storageKey}-`));
}

/**
 * As chaves com uma sessão guardada que ninguém reivindica: fora da lista de contas e que não são
 * a da página. Sobram quando a aba fecha entre a volta do Google e o registro da conta, ou no meio
 * da revogação da chave antiga de uma conta repetida. Verificadores PKCE sozinhos não contam: são
 * de um login em andamento, talvez noutra aba.
 */
export function orphanSessionKeys(activeKey: string): string[] {
  const list = readAccounts();
  // Sem lista legível não dá para saber de quem é cada sessão: nada é sobra.
  if (!list) return [];
  const listed = new Set(list.accounts.map((account) => account.storageKey));
  const orphans: string[] = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const name = localStorage.key(index);
      if (name !== null && storageKeySchema.safeParse(name).success && name !== activeKey) {
        if (!listed.has(name)) orphans.push(name);
      }
    }
  } catch {
    return [];
  }
  return orphans;
}

/** As sessões de todas as contas. A lista fica. */
export function clearAllStoredSessions(): void {
  removeStoredKeys(
    (name) =>
      name === DEFAULT_KEY ||
      name.startsWith(`${DEFAULT_KEY}-`) ||
      name.startsWith(`${DEFAULT_KEY}.`),
  );
}

/** A chave do "Adicionar conta" em andamento nesta aba. */
function readPendingKey(): string | null {
  try {
    const result = storageKeySchema.safeParse(sessionStorage.getItem(PENDING_KEY));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function removePendingNote(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Nada guardado para apagar.
  }
}

/**
 * Anota a chave do "Adicionar conta" antes de ir ao Google. Lança se o armazenamento recusar: sem
 * a anotação, a volta não saberia em que chave concluir o login.
 */
export function savePendingAccount(storageKey: string): void {
  sessionStorage.setItem(PENDING_KEY, storageKey);
}

/** Desiste do login em andamento: some a nota e o que ele tenha gravado na chave dele. */
export function discardPendingAccount(): void {
  const pending = readPendingKey();
  removePendingNote();
  if (pending === null) return;
  // Por garantia: a sessão de uma conta que já está na lista não é de um login em andamento.
  if (readAccounts()?.accounts.some((account) => account.storageKey === pending)) return;
  clearStoredSession(pending);
}

/** Deixa anotado, para depois da recarga, que a conta não pôde ser adicionada. */
export function markAddFailure(): void {
  try {
    sessionStorage.setItem(FAILED_KEY, '1');
  } catch {
    // Sem a marca, só o aviso deixa de aparecer.
  }
}

export function hasAddFailure(): boolean {
  try {
    return sessionStorage.getItem(FAILED_KEY) !== null;
  } catch {
    return false;
  }
}

export function clearAddFailure(): void {
  try {
    sessionStorage.removeItem(FAILED_KEY);
  } catch {
    // Nada guardado para apagar.
  }
}

// Uma lista ilegível deixaria sessões que ninguém mais alcança nem encerra. Elas são apagadas e
// vale a primeira chave; a lista é refeita no próximo registro.
function discardUnreadableList(): void {
  try {
    if (localStorage.getItem(ACCOUNTS_KEY) === null || readAccounts()) return;
  } catch {
    return;
  }
  removeStoredKeys((name) => name === ACCOUNTS_KEY || name.startsWith(`${DEFAULT_KEY}.`));
}

/** O provedor devolve a falha na query ou no fragmento (`#error=...`). */
export function hasAuthError({ search, hash }: { search: string; hash: string }): boolean {
  return [search, hash.slice(1)].some((params) => new URLSearchParams(params).has('error'));
}

/** Decide, antes de o cliente do Supabase existir, com qual chave esta página trabalha. */
export function bootAccount(url: URL): ActiveAccount {
  discardUnreadableList();
  const current = { storageKey: readAccounts()?.current ?? DEFAULT_KEY, adding: false };
  const pending = readPendingKey();
  if (pending === null) return current;

  const failed = hasAuthError(url);
  const returned = /^\/auth\/callback\/?$/.test(url.pathname) && url.searchParams.has('code');
  if (returned && !failed) return { storageKey: pending, adding: true };

  discardPendingAccount();
  if (failed) markAddFailure();
  return current;
}
