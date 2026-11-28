import type { Me } from '@env/shared';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';
import { queryKeys } from './queryKeys';
import { focusTitleOn } from './titleFocus';

const MAX_RETRIES = 3;

// A primeira parte de cada chave, que vale para qualquer pessoa.
const [ME] = queryKeys.me(null);
const [MEMBERS] = queryKeys.members(null);

// Erro 4xx é resposta definitiva (sem sessão, sem permissão, dado inválido): repetir não muda.
function shouldRetry(failureCount: number, error: Error): boolean {
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !isClientError && failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  // O servidor disse que a pessoa não faz mais parte da equipe: isso vale na hora, mesmo que a
  // próxima consulta do `/me` falhe. Ela continua sendo a palavra final, quando responder.
  async function dropMembership() {
    const queryKey = [ME];
    // Uma consulta em andamento traria o estado antigo e apagaria o que vamos gravar.
    await client.cancelQueries({ queryKey });
    client.setQueriesData<Me>({ queryKey }, (me) =>
      me?.state === 'member' ? { state: 'not_invited', email: me.user.email } : me,
    );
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
      focusTitleOn('/sem-permissao');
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
    mutationCache: new MutationCache({ onError: (error) => reactToLostAccess(error) }),
    defaultOptions: { queries: { retry: shouldRetry } },
  });
  return client;
}
