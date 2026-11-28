import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';
import { queryKeys } from './queryKeys';
import { focusTitleOn } from './titleFocus';

const MAX_RETRIES = 3;

// A primeira parte da chave do `/me`, que vale para qualquer pessoa.
const [ME] = queryKeys.me(null);

// Erro 4xx é resposta definitiva (sem sessão, sem permissão, dado inválido): repetir não muda.
function shouldRetry(failureCount: number, error: Error): boolean {
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !isClientError && failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  // O que a pessoa pode fazer mudou desde o último `/me` (saiu da equipe ou deixou de ser
  // admin): consultá-lo de novo faz o guard de rota e as telas se ajustarem.
  function reactToLostAccess(error: Error) {
    if (!(error instanceof ApiError)) return;
    if (error.code !== 'NOT_INVITED' && error.code !== 'FORBIDDEN') return;
    // A tela atual vai sumir: a próxima começa no título, para o foco não se perder.
    if (error.code === 'NOT_INVITED') focusTitleOn('/sem-permissao');
    void client.invalidateQueries({ queryKey: [ME] });
  }

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // Uma recusa do próprio `/me` não o pede de novo: seria um laço sem fim.
      onError: (error, query) => {
        if (query.queryKey[0] !== ME) reactToLostAccess(error);
      },
    }),
    mutationCache: new MutationCache({ onError: reactToLostAccess }),
    defaultOptions: { queries: { retry: shouldRetry } },
  });
  return client;
}
