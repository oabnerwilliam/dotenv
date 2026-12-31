import { type EventPage, eventPageSchema } from '@env/shared';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { apiFetch, isNotFound } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import { periodoFrom } from '../utils/functions';
import type { HistoryFilters } from '../utils/types';

/**
 * Os eventos do projeto, uma página por vez (`fetchNextPage` traz a seguinte). A API pagina por
 * cursor, então uma página nunca repete nem pula evento, mesmo com eventos novos chegando.
 */
export const useHistory = (filters: HistoryFilters) => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: queryKeys.history(userId, slug, filters),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }): Promise<EventPage> => {
      // O início do período é calculado a cada busca: a lista acompanha a meia-noite.
      const params = new URLSearchParams({
        from: periodoFrom(filters.periodo, new Date()).toISOString(),
      });
      if (filters.ambiente) params.set('environment', filters.ambiente);
      if (filters.tipo) params.set('type', filters.tipo);
      if (pageParam) params.set('cursor', pageParam);
      try {
        return await apiFetch(`/projects/${slug}/events?${params}`, eventPageSchema, { signal });
      } catch (error) {
        // O único 404 possível é o do projeto: a lista nova leva a "Projeto não encontrado".
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
        }
        throw error;
      }
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: userId !== null,
    // Sem rede a busca tem de falhar e mostrar a faixa, não ficar em pausa.
    networkMode: 'always',
    refetchOnReconnect: true,
  });
  const events = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);

  return {
    ...query,
    events,
    // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
    // fica na tela com o botão desativado.
    failedToLoad: !query.data && query.errorUpdateCount > 0,
  };
};
