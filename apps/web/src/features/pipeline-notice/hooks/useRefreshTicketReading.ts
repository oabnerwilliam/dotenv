import { ticketReadingSchema } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { apiFetch, isNotFound, SLOW_REQUEST_TIMEOUT_MS } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';

/** "Atualizar agora": a resposta é o estado novo da leitura, gravado direto no cache. */
export const useRefreshTicketReading = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.ticketReading(userId, slug), [userId, slug]);
  return useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${slug}/ticket-reading/refresh`, ticketReadingSchema, {
        method: 'POST',
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (reading) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, reading);
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
    },
  });
};
