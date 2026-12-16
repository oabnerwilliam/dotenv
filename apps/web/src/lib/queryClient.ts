import type { Me } from '@env/shared';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';
import { displayError } from './mutations';
import { justLeft } from './noTeam';
import { forgetTeamData } from './teamCache';
import { queryKeys } from './queryKeys';
import { focusTitleOn } from './titleFocus';
import { useSubmitFailure } from './useSubmitFailure';

const MAX_RETRIES = 3;

// A primeira parte de cada chave, que vale para qualquer pessoa.
const [ME] = queryKeys.me(null);
const [MEMBERS] = queryKeys.members(null);

// Erro 4xx é resposta definitiva (sem sessão, sem permissão, dado inválido): repetir não muda.
function shouldRetry(failureCount: number, error: Error): boolean {
  // Cada tentativa esperaria o prazo inteiro, e a tela ficaria minutos carregando.
  if (error instanceof ApiError && error.timedOut) return false;
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !isClientError && failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  // Quantas telas acompanham cada envio. O modal fechado durante o envio (ou a página trocada)
  // tira a dele, e a falha que chegar depois não tem onde aparecer.
  const watchers = new WeakMap<object, number>();
  const mutationCache: MutationCache = new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      reactToLostAccess(error);
      // O servidor pode ter gravado sem a resposta chegar: o que está na tela é relido.
      if (error instanceof ApiError && error.timedOut) void client.invalidateQueries();
      // Quem perdeu o acesso já vê a tela mudar.
      if (error instanceof ApiError && error.code === 'NOT_INVITED') return;
      if (watchers.get(mutation)) return;
      useSubmitFailure.getState().show({
        title: 'Não foi possível concluir o envio',
        message: displayError(error).message,
      });
    },
  });
  mutationCache.subscribe((event) => {
    if (event.type !== 'observerAdded' && event.type !== 'observerRemoved') return;
    // O observador que passa a outra mutação (novo `mutate`, `reset`) continua na tela: a
    // mutação antiga só deixa de ser acompanhada de verdade quando ele se desinscreve.
    if (event.type === 'observerRemoved' && event.observer.hasListeners()) return;
    const count = watchers.get(event.mutation) ?? 0;
    watchers.set(event.mutation, count + (event.type === 'observerAdded' ? 1 : -1));
  });

  // O servidor disse que a pessoa não faz mais parte da equipe: isso vale na hora, mesmo que a
  // próxima consulta do `/me` falhe. Ela continua sendo a palavra final, quando responder: o
  // `canCreateTeam` falso daqui só fecha a opção de criar até lá.
  async function dropMembership() {
    const queryKey = [ME];
    // Uma consulta em andamento traria o estado antigo e apagaria o que vamos gravar.
    await client.cancelQueries({ queryKey });
    let wasMember = false;
    client.setQueriesData<Me>({ queryKey }, (me) => {
      if (me?.state !== 'member') return me;
      wasMember = true;
      return justLeft(me.user.email);
    });
    // Só na passagem de membro para sem equipe: as consultas da equipe antiga que ainda falham
    // com `NOT_INVITED` chegam aqui de novo, e zerar o cache a cada uma seria um laço sem fim.
    if (wasMember) forgetTeamData(client);
    void client.invalidateQueries({ queryKey });
  }

  // O que a pessoa pode fazer mudou desde o último `/me` (saiu da equipe ou deixou de ser
  // admin): o guard de rota e as telas precisam se ajustar. Quem foi rebaixado também está com a
  // lista de membros velha. `source` é a consulta recusada, se foi uma: pedir de novo a própria
  // seria um laço sem fim.
  function reactToLostAccess(error: Error, source?: unknown) {
    if (!(error instanceof ApiError)) return;
    if (error.code !== 'NOT_INVITED' && error.code !== 'FORBIDDEN') return;
    if (error.code === 'NOT_INVITED') {
      // A tela atual vai sumir: a próxima começa no título, para o foco não se perder.
      focusTitleOn('/onboarding');
      void dropMembership();
      return;
    }
    void client.invalidateQueries({ queryKey: [ME] });
    if (source !== MEMBERS) void client.invalidateQueries({ queryKey: [MEMBERS] });
  }

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // Uma recusa do próprio `/me` não pede nada de novo: seria um laço sem fim.
      onError: (error, query) => {
        if (query.queryKey[0] !== ME) reactToLostAccess(error, query.queryKey[0]);
      },
    }),
    mutationCache,
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // Sem rede a busca tem de falhar e mostrar a faixa. No padrão ('online') ela ficaria em
        // pausa: nem dados novos, nem erro.
        networkMode: 'always',
        // Com `always` a biblioteca desliga isto por conta própria: religado, a volta da
        // conexão busca na hora.
        refetchOnReconnect: true,
      },
    },
  });
  return client;
}
