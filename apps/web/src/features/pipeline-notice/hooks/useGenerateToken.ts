import {
  ingestTokenCreatedSchema,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type PipelineNoticeView,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiFetch, isNotFound } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useNoticeCache } from './useNoticeCache';

/**
 * Gera o token (`replace: true` troca o anterior; sem ele, a API recusa se já existe). `done`
 * recebe o valor, que a tela mostra uma vez. Ele não entra na consulta; `gcTime: 0` apaga também
 * o resultado da própria mutação assim que a tela a larga.
 */
export const useGenerateToken = (done: (created: IngestTokenCreated) => void) => {
  const { userId, queryKey, path, queryClient } = useNoticeCache();
  return useMutation({
    mutationFn: (request: GenerateIngestToken) =>
      apiFetch(path + '/token', ingestTokenCreatedSchema, withBody('POST', request)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    gcTime: 0,
    onSuccess: async (created) => {
      // Só o estado entra no cache; o valor vai direto para a tela.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PipelineNoticeView>(queryKey, (data) =>
        data ? { ...data, token: created.state } : data,
      );
      done({ token: created.token, state: created.state });
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
      // Outro admin gerou o token antes: a tela refaz a consulta e passa a oferecer "Gerar de novo".
      if (error instanceof ApiError && error.code === 'STATE_CHANGED') {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
};
