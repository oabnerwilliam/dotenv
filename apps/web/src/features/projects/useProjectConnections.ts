// As conexões da equipe que o projeto usa: uma de código e uma de tarefas.
import {
  projectConnectionsSchema,
  type ProjectConnections,
  type ProjectConnectionsInput,
} from '@env/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isNotFound } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from './ProjectScope';

function useConnectionsCache() {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  return {
    userId,
    queryClient,
    queryKey: queryKeys.projectConnections(userId, slug),
    path: `/projects/${slug}/connections`,
  };
}

/** As conexões escolhidas para o projeto da tela. */
export function useProjectConnections() {
  const { userId, queryKey, path, queryClient } = useConnectionsCache();
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(path, projectConnectionsSchema, { signal });
      } catch (error) {
        // Numa consulta, o único 404 possível é o do projeto.
        if (isNotFound(error))
          void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
        throw error;
      }
    },
    enabled: userId !== null,
  });
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
}

/** Grava as duas escolhas juntas e põe a resposta da API no cache. */
export function useSaveProjectConnections() {
  const { userId, queryKey, path, queryClient } = useConnectionsCache();
  const { slug } = useProject();
  return useMutation({
    mutationFn: (input: ProjectConnectionsInput) =>
      apiFetch(path, projectConnectionsSchema, withBody('PUT', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<ProjectConnections>(queryKey, saved);
      void queryClient.invalidateQueries({ queryKey });
      // A lista de repositórios é da conexão de código escolhida.
      void queryClient.invalidateQueries({ queryKey: queryKeys.repositories(userId, slug) });
      // As regras trazem o padrão sugerido pela conexão de tarefas.
      void queryClient.invalidateQueries({ queryKey: queryKeys.rules(userId, slug) });
    },
    onError: () => {
      // 404 (conexão removida ou projeto arquivado) ou 409: as listas da tela estão velhas.
      void queryClient.invalidateQueries({ queryKey: queryKeys.connections(userId) });
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
