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

/**
 * Encerra a sessão da página só neste navegador. A cópia local é apagada antes da chamada ao
 * servidor, então a pessoa sai mesmo que o Supabase falhe; por isso a falha é ignorada. Sem rede
 * e com o token vencido, o `supabase-js` pode levar cerca de 30 s para desistir.
 */
export async function endLocalSession(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Nada a fazer: quem chamou segue em frente.
  } finally {
    // Por garantia: se o `signOut` lançou, o token não fica no navegador.
    clearStoredSession(activeAccount.storageKey);
  }
}

/** Encerra a sessão de qualquer conta salva, no servidor e no navegador. */
export async function endStoredSession(storageKey: string): Promise<void> {
  // Duas instâncias na mesma chave se atrapalham: a da página é sempre a principal.
  if (storageKey === activeAccount.storageKey) return endLocalSession();

  // Cliente de passagem: não lê o endereço (um `?error=` seria tratado por ele) nem renova o
  // token por conta própria. O `signOut` renova um token vencido antes de revogar.
  const { auth } = createAuthClient(storageKey, {
    detectSessionInUrl: false,
    autoRefreshToken: false,
  });
  try {
    await auth.signOut({ scope: 'local' });
  } catch {
    // A cópia local é apagada do mesmo jeito.
  } finally {
    clearStoredSession(storageKey);
    // Fecha o canal entre abas e os temporizadores.
    await auth.dispose();
  }
}
