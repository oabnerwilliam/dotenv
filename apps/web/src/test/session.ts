// Sessão de mentira para os testes: o `supabase-js` real lê o que gravamos aqui, como leria
// depois de um login de verdade. Nada do Supabase é substituído por simulação.
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const SUPABASE_URL = 'http://127.0.0.1:54321';
const STORAGE_KEY = 'env.auth';

type SessionOptions = { userId?: string; accessToken?: string; email?: string; name?: string };

export function fakeSession({
  userId = 'user-alex',
  accessToken = 'token-alex',
  email = 'alex@acme.example',
  name,
}: SessionOptions = {}) {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${userId}`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: userId,
      aud: 'authenticated',
      email,
      app_metadata: { provider: 'google' },
      // Sem nome, a lista de contas mostra o e-mail.
      user_metadata: name ? { full_name: name } : {},
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}

export function seedSession(options?: SessionOptions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(fakeSession(options)));
}

export function storedSession() {
  return localStorage.getItem(STORAGE_KEY);
}

type TestAccount = Required<SessionOptions> & {
  storageKey: string;
  lastUsedAt: number;
};

function testAccount(who: string, name: string, storageKey: string): TestAccount {
  return {
    storageKey,
    name,
    userId: `user-${who}`,
    accessToken: `token-${who}`,
    email: `${who}@acme.example`,
    lastUsedAt: 1,
  };
}

/** Pessoas fictícias com várias contas no mesmo navegador. Alex usa a chave de sempre. */
export const ALEX = testAccount('alex', 'Alex Souza', STORAGE_KEY);
export const BIA = testAccount('bia', 'Bia Lima', `env.auth.${'b'.repeat(32)}`);
export const CAIO = testAccount('caio', 'Caio Reis', `env.auth.${'c'.repeat(32)}`);
export const DAVI = testAccount('davi', 'Davi Rocha', `env.auth.${'d'.repeat(32)}`);
export const ELISA = testAccount('elisa', 'Elisa Nunes', `env.auth.${'e'.repeat(32)}`);
/** A chave de um "Adicionar conta" em andamento. */
export const NEW_KEY = `env.auth.${'9'.repeat(32)}`;

/** Várias contas salvas, cada uma com a sua sessão. A primeira é a atual. */
export function seedAccounts(...accounts: [TestAccount, ...TestAccount[]]) {
  for (const account of accounts) {
    localStorage.setItem(account.storageKey, JSON.stringify(fakeSession(account)));
  }
  localStorage.setItem(
    'env.contas',
    JSON.stringify({
      current: accounts[0].storageKey,
      accounts: accounts.map(({ storageKey, userId, name, email, lastUsedAt }) => ({
        storageKey,
        id: userId,
        name,
        email,
        lastUsedAt,
      })),
    }),
  );
}

/** O que "Adicionar conta" deixa no navegador antes de ir ao Google. */
export function seedPendingAccount() {
  sessionStorage.setItem('env.conta-nova', NEW_KEY);
  localStorage.setItem(`${NEW_KEY}-code-verifier`, JSON.stringify('verificador-da-conta-nova'));
}

/** Responde a troca do código pela sessão e devolve o que foi enviado. */
export function exchangeAnswers(session: ReturnType<typeof fakeSession> | 400) {
  const sent: unknown[] = [];
  server.use(
    http.post(`${SUPABASE_URL}/auth/v1/token`, async ({ request }) => {
      sent.push(await request.json());
      return session === 400
        ? HttpResponse.json({ code: 'bad_code', msg: 'falhou' }, { status: 400 })
        : HttpResponse.json(session);
    }),
  );
  return sent;
}

/** Segura o logout até `release()`: como a saída sem rede, que demora. */
export function logoutHeld() {
  const scopes: Array<string | null> = [];
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  server.use(
    http.post(`${SUPABASE_URL}/auth/v1/logout`, async ({ request }) => {
      scopes.push(new URL(request.url).searchParams.get('scope'));
      await released;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { scopes, release: () => release() };
}

/** Responde o logout do Supabase e devolve a lista dos escopos pedidos. */
export function logoutAnswers(status: 204 | 500) {
  const scopes: Array<string | null> = [];
  server.use(
    http.post(`${SUPABASE_URL}/auth/v1/logout`, ({ request }) => {
      scopes.push(new URL(request.url).searchParams.get('scope'));
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json({ message: 'falhou' }, { status });
    }),
  );
  return scopes;
}
