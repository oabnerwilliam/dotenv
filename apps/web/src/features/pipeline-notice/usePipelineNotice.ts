// O aviso do pipeline do projeto: o estado do token, os últimos avisos e os trechos.
import {
  deployReadingSchema,
  ingestTokenCreatedSchema,
  pipelineNoticeViewSchema,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type PipelineNoticeView,
} from '@env/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, isNotFound, SLOW_REQUEST_TIMEOUT_MS } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';

function useNoticeCache() {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  return {
    userId,
    queryClient,
    queryKey: queryKeys.pipelineNotice(userId, slug),
    path: `/projects/${slug}/pipeline-notice`,
  };
}

export function usePipelineNotice() {
  const { userId, queryKey, path, queryClient } = useNoticeCache();
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(path, pipelineNoticeViewSchema, { signal });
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

/**
 * Gera o token (`replace: true` troca o anterior; sem ele, a API recusa se já existe). `done`
 * recebe o valor, que a tela mostra uma vez. Ele não entra na consulta; `gcTime: 0` apaga também
 * o resultado da própria mutação assim que a tela a larga.
 */
export function useGenerateToken(done: (created: IngestTokenCreated) => void) {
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
}

/**
 * "Atualizar agora": lê já os deploys do projeto na plataforma de código. A resposta é o estado
 * novo da leitura; as observações novas chegam na consulta, refeita em seguida.
 */
export function useRefreshReading() {
  const { userId, queryKey, queryClient } = useNoticeCache();
  const { slug } = useProject();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${slug}/deploy-reading/refresh`, deployReadingSchema, {
        method: 'POST',
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (reading) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PipelineNoticeView>(queryKey, (data) =>
        data ? { ...data, reading } : data,
      );
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
    },
  });
}
