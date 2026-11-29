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
  readAccounts,
  rememberAccount,
  removeAccount,
  setCurrentAccount,
} from './accounts';
import { signOutCurrent } from './accountActions';
import { apiFetch } from './api';
import { restartApp } from './navigation';
import { queryKeys } from './queryKeys';
import { forgetReturnPath, resumeReturnPath } from './returnPath';
import { activeAccount, endStoredSession, supabase } from './supabase';

export type Session =
  | { status: 'loading'; userId: null }
  | { status: 'signed_out'; userId: null }
  | { status: 'signed_in'; userId: string };

const SessionContext = createContext<Session | null>(null);

/** Põe na lista de contas quem está com a sessão desta página. */
function registerAccount(user: User): void {
  const { storageKey, adding } = activeAccount;
  const { accepted, retired } = rememberAccount(storageKey, user, { adding });
  if (!accepted) return;
  activeAccount.adding = false;
  if (retired.length === 0) return;
  // Num momento à parte: quem chamou é o `onAuthStateChange`, que não pode esperar pelo Supabase.
  setTimeout(() => {
    for (const key of retired) void endStoredSession(key);
  });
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
  if (!isStaleAccount(activeAccount)) return;
  forgetReturnPath();
  restartApp('/');
}

/** Acompanha a sessão do Supabase. O token continua com o `supabase-js`; aqui fica só o id. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  // `undefined`: o Supabase ainda não respondeu. `null`: ninguém entrou.
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    resumeReturnPath();
    let previous: string | null | undefined;
    // Nada de chamar o Supabase aqui dentro: ele espera este retorno e os dois travariam.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // A conta atual já é outra e a página vai recarregar: reagir só piscaria o login.
      if (isStaleAccount(activeAccount)) return;
      if (session) {
        registerAccount(session.user);
      } else if (retireEndedAccount()) {
        restartApp();
        return;
      }
      const next = session?.user.id ?? null;
      // Saiu, a sessão expirou ou outra pessoa entrou (nesta ou em outra aba): o que estava em
      // cache era de quem saiu.
      const changedUser = previous !== undefined && previous !== next;
      if (event === 'SIGNED_OUT' || changedUser) queryClient.clear();
      // Só quando alguém entra: uma renovação de token mantém a mesma pessoa.
      if (changedUser && next !== null) resumeReturnPath();
      previous = next;
      setUserId(next);
    });

    // É por este evento que as abas se acertam: o canal do `supabase-js` é separado por chave.
    const onStorage = ({ key }: StorageEvent) => {
      if (key === ACCOUNTS_KEY) followCurrentAccount();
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

    return () => {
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

/** Quem é a pessoa para o app: membro, dona sem equipe ou sem convite. */
export function useMe() {
  const { userId } = useSession();
  return useQuery({
    queryKey: queryKeys.me(userId),
    queryFn: ({ signal }) => apiFetch('/me', meSchema, { signal }),
    enabled: userId !== null,
  });
}

/** Leva o navegador ao Google. Na volta, o `supabase-js` troca o código pela sessão. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      // Sem isto, depois de sair o Google pode voltar direto à mesma conta.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

/** É um hook porque sair também precisa esvaziar o cache do React Query. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const restarting = await signOutCurrent();
    // Indo para outra conta, a recarga zera tudo; limpar antes faria a tela antiga consultar de
    // novo sem sessão.
    if (!restarting) queryClient.clear();
  }, [queryClient]);
}

/** Os dados de quem já é membro (equipe, usuário, projeto padrão). Para as telas da casca. */
export function useMember() {
  const { data: me } = useMe();
  return me?.state === 'member' ? me : undefined;
}
