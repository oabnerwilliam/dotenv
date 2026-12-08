// No front, o Supabase serve só para o login. Dados vêm sempre da API.
import { createClient } from '@supabase/supabase-js';
import { bootAccount, clearStoredSession } from './accounts';
import { env } from './env';

/** A conta desta página, decidida antes de o cliente existir e fixa até a próxima carga. */
export const activeAccount = bootAccount(new URL(window.location.href));

/** Cada conta tem a própria `storageKey`, e o `supabase-js` guarda a sessão dela ali. */
export function createAuthClient(
  storageKey: string,
  options?: { detectSessionInUrl?: boolean; autoRefreshToken?: boolean },
) {
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    // PKCE: o Google devolve um código que só este navegador consegue trocar pela sessão.
    // O e2e grava a sessão na chave da primeira conta, `env.auth`.
    auth: { flowType: 'pkce', storageKey, ...options },
  });
}

/** O cliente da conta atual: o único que a página usa para ler a sessão. */
export const supabase = createAuthClient(activeAccount.storageKey);

/**
 * Leva o navegador ao Google, sempre com a escolha de conta. O cliente recebido define a chave em
 * que a sessão será guardada na volta.
 */
export async function startGoogleSignIn({ auth }: ReturnType<typeof createAuthClient>) {
  const { error } = await auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      // Sem isto, depois de sair o Google pode voltar direto à mesma conta.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

/** Quanto esperar o servidor revogar a sessão: a pessoa já saiu, e sem rede ele nem responderia. */
export const REVOKE_TIMEOUT_MS = 5000;

/** O token de acesso guardado numa chave, para revogar depois de apagá-lo. `null` se não houver. */
function storedAccessToken(storageKey: string): string | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    const token = (stored as { access_token?: unknown } | null)?.access_token;
    return typeof token === 'string' ? token : null;
  } catch {
    return null;
  }
}

/**
 * Pede ao servidor para revogar a sessão (só a deste navegador), com prazo curto. Nunca lança: a
 * cópia local já foi apagada e a pessoa saiu de qualquer jeito. Um token vencido é recusado pelo
 * servidor e a sessão dele só expira sozinha, mas ela já não existe neste navegador.
 */
async function revokeSession(accessToken: string | null): Promise<void> {
  if (accessToken === null) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVOKE_TIMEOUT_MS);
  try {
    await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: {
        apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
      // Fechar a aba no meio não cancela o pedido.
      keepalive: true,
    });
  } catch {
    // Sem rede, prazo esgotado ou recusado: nada a fazer.
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Encerra a sessão da página só neste navegador. A cópia local é apagada primeiro, antes de
 * qualquer espera: sem rede e com o token vencido o `supabase-js` leva cerca de 30 s para
 * desistir, e nesse tempo a conta não pode continuar salva (fechar a aba a deixaria lá). Com a
 * cópia já apagada, a espera que sobra é a da revogação, de no máximo `REVOKE_TIMEOUT_MS`. O
 * `signOut` fica só para avisar a página (`SIGNED_OUT`); a revogação no servidor é feita aqui, com
 * o token guardado antes.
 */
export async function endLocalSession(): Promise<void> {
  const { storageKey } = activeAccount;
  const accessToken = storedAccessToken(storageKey);
  clearStoredSession(storageKey);
  const revoked = revokeSession(accessToken);
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Nada a fazer: quem chamou segue em frente.
  } finally {
    // Por garantia: nenhuma renovação em andamento deixa o token de volta no navegador.
    clearStoredSession(storageKey);
  }
  await revoked;
}

/** Encerra a sessão de qualquer conta salva, no servidor e no navegador. */
export async function endStoredSession(storageKey: string): Promise<void> {
  // A chave da página é sempre do cliente principal: um segundo cliente na mesma chave atrapalha.
  if (storageKey === activeAccount.storageKey) return endLocalSession();

  // Sem cliente do `supabase-js`: apaga primeiro e revoga com o token guardado. Uma conta parada
  // com o token vencido não é renovada só para ser revogada.
  const accessToken = storedAccessToken(storageKey);
  clearStoredSession(storageKey);
  await revokeSession(accessToken);
}
