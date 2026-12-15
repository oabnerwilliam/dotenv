import { meSchema } from '@env/shared';
import type { User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  ACCOUNTS_KEY,
  discardPendingAccount,
  hasStoredSession,
  isStaleAccount,
  newAccountKey,
  nextAccount,
  orphanSessionKeys,
  readAccounts,
  rememberAccount,
  removeAccount,
  setCurrentAccount,
} from './accounts';
import { abandonAddedAccount, signOutCurrent } from './accountActions';
import { apiFetch } from './api';
import { restartApp } from './navigation';
import { queryKeys } from './queryKeys';
import { useSubmitFailure } from './useSubmitFailure';
import {
  followSignOut,
  forgetReturnPath,
  restoreReturnPath,
  resumeReturnPath,
  SIGNED_OUT_KEY,
} from './returnPath';
import { activeAccount, endStoredSession, startGoogleSignIn, supabase } from './supabase';
import { isSigningOut } from './useSigningOut';

/**
 * Quanto esperar, depois de abrir o app, para varrer sessões guardadas fora da lista. Outra aba
 * pode estar no meio do registro de uma conta nova (a sessão chega antes da lista): a espera
 * evita apagar a dela.
 */
export const ORPHAN_SWEEP_DELAY_MS = 5000;
/** Uma sobra só é apagada se continuar sobra, igual, depois deste tempo: registrar leva instantes. */
export const ORPHAN_CONFIRM_DELAY_MS = 2000;

export type Session =
  | { status: 'loading'; userId: null }
  | { status: 'signed_out'; userId: null }
  | { status: 'signed_in'; userId: string };

const SessionContext = createContext<Session | null>(null);

function readRaw(storageKey: string): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

/** Põe na lista quem está com a sessão desta página. `false`: não há lugar para mais uma conta. */
function registerAccount(user: User): boolean {
  const { storageKey, adding } = activeAccount;
  const { accepted, retired } = rememberAccount(storageKey, user, { adding });
  if (!accepted) return false;
  activeAccount.adding = false;
  if (retired.length > 0) {
    // Num momento à parte: quem chamou é o `onAuthStateChange`, que não pode esperar pelo
    // Supabase.
    setTimeout(() => {
      for (const key of retired) void endStoredSession(key);
    });
  }
  return true;
}

/**
 * A sessão desta conta acabou sozinha (expirou ou a API recusou): ela sai da lista. Devolve se há
 * outra conta salva, caso em que a página precisa recomeçar numa chave nova.
 */
function retireEndedAccount(): boolean {
  const { storageKey } = activeAccount;
  const list = readAccounts();
  const listed =
    list?.current === storageKey &&
    list.accounts.some((account) => account.storageKey === storageKey);
  // Sem rede a sessão vem nula, mas continua guardada: não acabou.
  if (!listed || hasStoredSession(storageKey)) return false;

  const others = nextAccount(storageKey) !== undefined;
  // Chave nova: quem entrar em seguida não herda a desta conta.
  if (others) setCurrentAccount(newAccountKey());
  removeAccount(storageKey);
  // Se a lista não pôde ser gravada, recarregar repetiria tudo.
  return others && readAccounts()?.current !== storageKey;
}

/** Outra aba mudou a conta atual: o destino guardado era desta, e a página recomeça na outra. */
function followCurrentAccount(): void {
  // Durante a saída, quem recarrega é ela, ao terminar: antes, a sessão poderia ficar guardada.
  if (isSigningOut() || !isStaleAccount(activeAccount)) return;
  forgetReturnPath();
  restartApp('/');
}

/** Acompanha a sessão do Supabase. O token continua com o `supabase-js`; aqui fica só o id. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  // `undefined`: o Supabase ainda não respondeu. `null`: ninguém entrou.
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    restoreReturnPath();
    let previous: string | null | undefined;
    // O "Adicionar conta" não deu certo e a página vai recarregar: nada mais muda na tela.
    let abandoned = false;
    const abandon = () => {
      abandoned = true;
      // Fora do retorno do `onAuthStateChange`, pelo mesmo motivo de baixo.
      setTimeout(() => void abandonAddedAccount());
    };
    // Nada de chamar o Supabase aqui dentro: ele espera este retorno e os dois travariam.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // A conta atual já é outra e a página vai recarregar: reagir só piscaria o login.
      if (abandoned || isStaleAccount(activeAccount)) return;
      if (session) {
        // Duas abas adicionando ao mesmo tempo podem passar do limite.
        if (!registerAccount(session.user)) return abandon();
      } else if (activeAccount.adding) {
        // A volta do Google terminou sem sessão: a troca do código falhou.
        return abandon();
      } else if (retireEndedAccount()) {
        restartApp();
        return;
      }
      const next = session?.user.id ?? null;
      // Saiu, a sessão expirou ou outra pessoa entrou (nesta ou em outra aba): o que estava em
      // cache era de quem saiu.
      const changedUser = previous !== undefined && previous !== next;
      if (event === 'SIGNED_OUT' || changedUser) {
        queryClient.clear();
        useSubmitFailure.getState().dismiss();
      }
      // Só quando alguém entra, inclusive na carga da página: uma renovação de token mantém a
      // mesma pessoa.
      if (next !== null && next !== previous) resumeReturnPath();
      previous = next;
      setUserId(next);
    });

    // É por este evento que as abas se acertam: o canal do `supabase-js` é separado por chave.
    const onStorage = ({ key, newValue }: StorageEvent) => {
      if (key === ACCOUNTS_KEY) followCurrentAccount();
      // Outra aba saiu desta conta: o guard daqui vai ver a sessão acabar, mas o destino não
      // deve ser guardado (a aba que saiu avisa antes de encerrar).
      if (key === SIGNED_OUT_KEY) followSignOut(newValue, activeAccount.storageKey);
    };
    // Página restaurada pelo "voltar" do navegador: nada foi carregado de novo.
    const onPageShow = ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return;
      discardPendingAccount();
      followCurrentAccount();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    followCurrentAccount();

    // Sessão guardada que ninguém lista não pode ser vista nem encerrada pela pessoa: sai daqui.
    let confirm: ReturnType<typeof setTimeout> | undefined;
    const sweep = setTimeout(() => {
      if (isSigningOut()) return;
      const seen = new Map(
        orphanSessionKeys(activeAccount.storageKey).map((key) => [key, readRaw(key)]),
      );
      // Segunda conferência: uma conta que outra aba está registrando já terá entrado na lista.
      confirm = setTimeout(() => {
        if (isSigningOut()) return;
        for (const key of orphanSessionKeys(activeAccount.storageKey)) {
          if (seen.get(key) === readRaw(key)) void endStoredSession(key);
        }
      }, ORPHAN_CONFIRM_DELAY_MS);
    }, ORPHAN_SWEEP_DELAY_MS);

    return () => {
      clearTimeout(sweep);
      clearTimeout(confirm);
      data.subscription.unsubscribe();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [queryClient]);

  let session: Session;
  if (userId === undefined) session = { status: 'loading', userId: null };
  else if (userId === null) session = { status: 'signed_out', userId };
  else session = { status: 'signed_in', userId };

  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession precisa estar dentro do AuthProvider.');
  return session;
}

/** Quem é a pessoa para o app: membro, sem equipe (com e-mail verificado) ou com e-mail não verificado. */
export function useMe() {
  const { userId } = useSession();
  return useQuery({
    queryKey: queryKeys.me(userId),
    queryFn: ({ signal }) => apiFetch('/me', meSchema, { signal }),
    enabled: userId !== null,
  });
}

/** Leva o navegador ao Google. Na volta, o `supabase-js` troca o código pela sessão. */
export function signInWithGoogle(): Promise<void> {
  return startGoogleSignIn(supabase);
}

/** É um hook porque sair também precisa esvaziar o cache do React Query. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const restarting = await signOutCurrent();
    // Indo para outra conta, a recarga zera tudo; limpar antes faria a tela antiga consultar de
    // novo sem sessão.
    if (!restarting) {
      queryClient.clear();
      useSubmitFailure.getState().dismiss();
    }
  }, [queryClient]);
}

/** Os dados de quem já é membro (equipe, usuário, projeto padrão). Para as telas da casca. */
export function useMember() {
  const { data: me } = useMe();
  return me?.state === 'member' ? me : undefined;
}
