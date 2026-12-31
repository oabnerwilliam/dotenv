import {
  projectConnectionsSchema,
  type ProjectConnections,
  type ProjectConnectionsInput,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from './useProject';
import { useProjectConnectionsCache } from './useProjectConnectionsCache';

/** Grava as duas escolhas juntas e põe a resposta da API no cache. */
export const useSaveProjectConnections = () => {
  const { userId, queryKey, path, queryClient } = useProjectConnectionsCache();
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
};
