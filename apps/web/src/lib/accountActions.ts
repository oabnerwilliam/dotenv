// O que a pessoa faz com as contas salvas. Toda mudança de conta termina recarregando o app.
import {
  clearAllStoredSessions,
  newAccountKey,
  nextAccount,
  readAccounts,
  removeAccount,
  setCurrentAccount,
} from './accounts';
import { restartApp } from './navigation';
import { forgetReturnPath } from './returnPath';
import { activeAccount, endLocalSession, endStoredSession } from './supabase';

// Em todas as ações a lista muda antes do que for demorado: as outras abas recarregam na hora, e
// esta deixa de reagir à sessão antiga. O destino guardado nunca passa de uma conta para outra.

/** Passa a usar outra conta salva, sem passar pelo Google. */
export function switchAccount(storageKey: string): void {
  if (storageKey === activeAccount.storageKey) return;
  forgetReturnPath();
  setCurrentAccount(storageKey);
  restartApp('/');
}

/**
 * Sai só da conta desta página. Devolve se há outra conta, caso em que o app recarrega nela; sem
 * outra, quem leva ao login é o guard da rota, ao ver a sessão acabar.
 */
export async function signOutCurrent(): Promise<boolean> {
  const { storageKey } = activeAccount;
  // Antes de encerrar: o guard de rota reage assim que a sessão acaba.
  forgetReturnPath();
  const next = nextAccount(storageKey);
  if (next) setCurrentAccount(next.storageKey);
  await endLocalSession();
  removeAccount(storageKey);
  if (next) restartApp('/');
  return next !== undefined;
}

/** Encerra todas as sessões deste navegador. */
export async function signOutAll(): Promise<void> {
  forgetReturnPath();
  const listed = readAccounts()?.accounts.map((account) => account.storageKey) ?? [];
  const keys = new Set([activeAccount.storageKey, ...listed]);
  setCurrentAccount(newAccountKey());
  await Promise.all(
    [...keys].map(async (storageKey) => {
      await endStoredSession(storageKey);
      // Só depois de encerrada: se a aba fechar no meio, o que sobrou continua visível.
      removeAccount(storageKey);
    }),
  );
  // O que não estava na lista (verificadores, sobras) também sai.
  clearAllStoredSessions();
  restartApp('/login');
}
