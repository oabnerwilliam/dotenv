// A leitura dos tickets no gerenciador de tarefas: uma consulta própria, para a falha de uma
// leitura não esconder a outra (a do código usa a consulta do aviso do pipeline).
import { ticketReadingSchema } from '@env/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isNotFound, SLOW_REQUEST_TIMEOUT_MS } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';

export function useTicketReading() {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.ticketReading(userId, slug),
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(`/projects/${slug}/ticket-reading`, ticketReadingSchema, { signal });
      } catch (error) {
        // Numa consulta, o único 404 possível é o do projeto.
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
        }
        throw error;
      }
    },
    enabled: userId !== null,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
}

/** "Atualizar agora": a resposta é o estado novo da leitura, gravado direto no cache. */
export function useRefreshTicketReading() {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.ticketReading(userId, slug);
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
}
