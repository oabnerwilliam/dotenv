import { boardRefreshSchema } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isNotFound, SLOW_REQUEST_TIMEOUT_MS } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';

/**
 * A conferência pedida pelo admin no board: PRs mesclados, deploys e tickets, na hora. A resposta
 * diz o que liberou e o que falhou; o board é buscado por quem chamou.
 */
export const useBoardRefresh = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${slug}/refresh`, boardRefreshSchema, {
        method: 'POST',
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
    },
    // As Leituras das conexões mostram quando cada uma rodou: ficaram velhas.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.pipelineNotice(userId, slug) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ticketReading(userId, slug) });
    },
  });
};
