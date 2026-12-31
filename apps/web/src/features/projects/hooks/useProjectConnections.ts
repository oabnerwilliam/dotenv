// As conexões da equipe que o projeto usa: uma de código e uma de tarefas.
import { projectConnectionsSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, isNotFound } from '../../../lib/api';
import { queryKeys } from '../../../lib/queryKeys';
import { useProjectConnectionsCache } from './useProjectConnectionsCache';

/** As conexões escolhidas para o projeto da tela. */
export const useProjectConnections = () => {
  const { userId, queryKey, path, queryClient } = useProjectConnectionsCache();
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
};
