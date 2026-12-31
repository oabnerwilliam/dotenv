import type { PipelineNoticeView } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { apiFetch, isNotFound } from '../../../lib/api';
import { useNoticeCache } from './useNoticeCache';

/** Retira a autorização de um repositório (vale na hora). `done` roda quando a API aceita. */
export const useRemoveRepository = (id: string, done: () => void) => {
  const { queryKey, path, queryClient } = useNoticeCache();
  return useMutation({
    mutationFn: () => apiFetch(`${path}/repositories/${id}`, z.undefined(), { method: 'DELETE' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PipelineNoticeView>(queryKey, (data) =>
        data
          ? {
              ...data,
              identity: {
                ...data.identity,
                repositories: data.identity.repositories.filter((item) => item.id !== id),
              },
            }
          : data,
      );
      done();
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      // Já não existe (outro admin removeu) ou o projeto sumiu: a tela se atualiza.
      if (isNotFound(error)) void queryClient.invalidateQueries({ queryKey });
    },
  });
};
