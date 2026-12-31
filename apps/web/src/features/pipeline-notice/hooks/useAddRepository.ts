import {
  ingestRepositorySchema,
  type AddIngestRepository,
  type PipelineNoticeView,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiFetch, isNotFound } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useNoticeCache } from './useNoticeCache';

/** Autoriza um repositório a avisar o projeto. `done` roda quando a API aceita. */
export const useAddRepository = (done: () => void) => {
  const { userId, queryKey, path, queryClient } = useNoticeCache();
  return useMutation({
    mutationFn: (input: AddIngestRepository) =>
      apiFetch(path + '/repositories', ingestRepositorySchema, withBody('POST', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (created) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PipelineNoticeView>(queryKey, (data) =>
        data
          ? {
              ...data,
              identity: {
                ...data.identity,
                repositories: [...data.identity.repositories, created],
              },
            }
          : data,
      );
      done();
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
      // Repetido ou no limite: outro admin pode ter mexido na lista; a tela a refaz.
      if (error instanceof ApiError && error.code === 'CONFLICT') {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
};
