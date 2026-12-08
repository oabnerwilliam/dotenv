// O que a pessoa faz com as contas salvas. Toda mudança de conta termina recarregando o app.
import {
  clearAllStoredSessions,
  DEFAULT_KEY,
  discardPendingAccount,
  hasStoredSession,
  isStaleAccount,
  markAddFailure,
  MAX_ACCOUNTS,
  newAccountKey,
  nextAccount,
  readAccounts,
  removeAccount,
  savedAccounts,
  savePendingAccount,
  setCurrentAccount,
} from './accounts';
import { restartApp } from './navigation';
import { announceSignOut, clearReturnPath, forgetReturnPath } from './returnPath';
import {
  activeAccount,
  createAuthClient,
  endLocalSession,
  endStoredSession,
  startGoogleSignIn,
} from './supabase';
import { useAccountNotice } from './useAccountNotice';
import { isSigningOut, useSigningOut } from './useSigningOut';

// Em todas as ações a lista muda antes do que for demorado: as outras abas recarregam na hora, e
// esta deixa de reagir à sessão antiga. O destino guardado nunca passa de uma conta para outra.
// Enquanto uma saída acontece, nenhuma outra ação de conta vale.

/** Passa a usar outra conta salva, sem passar pelo Google. */
export function switchAccount(storageKey: string): void {
  if (isSigningOut() || storageKey === activeAccount.storageKey) return;
  useAccountNotice.getState().dismiss();
  forgetReturnPath();
  setCurrentAccount(storageKey);
  restartApp('/');
}

/**
 * Leva ao Google para entrar com mais uma conta, numa chave nova. A conta atual não é tocada: se
 * a pessoa desistir, ela continua nela.
 */
export async function addAccount(): Promise<void> {
  if (isSigningOut() || savedAccounts().length >= MAX_ACCOUNTS) return;
  const notice = useAccountNotice.getState();
  notice.dismiss();
  const storageKey = newAccountKey();
  try {
    savePendingAccount(storageKey);
    // Só apaga: se a pessoa desistir, o destino desta conta volta a ser guardado normalmente.
    clearReturnPath();
    // Cliente de passagem: só grava o verificador PKCE na chave nova.
    const client = createAuthClient(storageKey, {
      detectSessionInUrl: false,
      autoRefreshToken: false,
    });
    try {
      await startGoogleSignIn(client);
    } finally {
      await client.auth.dispose();
    }
  } catch {
    discardPendingAccount();
    notice.show();
  }
}

/**
 * O login de "Adicionar conta" voltou e não pode ser aproveitado (a troca do código falhou ou não
 * há mais lugar): encerra o que ele criou e volta à conta anterior, com o aviso.
 */
export async function abandonAddedAccount(): Promise<void> {
  const previous = readAccounts()?.current ?? DEFAULT_KEY;
  await endLocalSession();
  discardPendingAccount();
  if (!hasStoredSession(previous)) {
    // Não há conta anterior: o retorno com erro leva ao login, com a faixa de lá.
    restartApp('/auth/callback?error=add_account');
    return;
  }
  markAddFailure();
  restartApp('/');
}

/** Marca o começo de uma saída, com as contas que o menu mostra até ela terminar. */
function startLeaving(kind: 'current' | 'all'): void {
  useAccountNotice.getState().dismiss();
  useSigningOut.setState({ leaving: { kind, accounts: savedAccounts() } });
}

const stopLeaving = () => useSigningOut.setState({ leaving: null });

/**
 * Sai só da conta desta página. Devolve `true` quando quem chamou não tem mais o que fazer: o app
 * vai recarregar, ou já havia uma saída em andamento. Com `false`, não há outra conta, e quem leva
 * ao login é o guard da rota, ao ver a sessão acabar.
 */
export async function signOutCurrent(): Promise<boolean> {
  if (isSigningOut()) return true;
  startLeaving('current');
  const { storageKey } = activeAccount;
  // Antes de encerrar: o guard de rota reage assim que a sessão acaba, nesta aba e nas outras.
  forgetReturnPath();
  announceSignOut(storageKey);
  const next = nextAccount(storageKey);
  if (next) setCurrentAccount(next.storageKey);
  // Antes do que demora: as outras abas deixam de listar a conta, e ela não fica salva.
  removeAccount(storageKey);
  await endLocalSession();
  // Sem outra conta ao começar, outra aba ainda pode ter passado a usar uma durante a saída.
  if (next || isStaleAccount(activeAccount)) {
    // O andamento continua até a página recarregar: nada volta a ficar ativo antes disso.
    restartApp('/');
    return true;
  }
  stopLeaving();
  return false;
}

/** Encerra todas as sessões deste navegador. */
export async function signOutAll(): Promise<void> {
  if (isSigningOut()) return;
  startLeaving('all');
  forgetReturnPath();
  announceSignOut('all');
  const listed = readAccounts()?.accounts.map((account) => account.storageKey) ?? [];
  const keys = new Set([activeAccount.storageKey, ...listed]);
  setCurrentAccount(newAccountKey());
  await Promise.all(
    [...keys].map((storageKey) => {
      // A sessão é apagada antes de qualquer espera: fechar a aba no meio não deixa nada salvo.
      removeAccount(storageKey);
      return endStoredSession(storageKey);
    }),
  );
  // O que não estava na lista (verificadores, sobras) também sai.
  clearAllStoredSessions();
  restartApp('/login');
}
