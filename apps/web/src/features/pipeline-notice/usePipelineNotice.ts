// O aviso do pipeline do projeto: o estado do token, os deploys recentes e os trechos.
import {
  codeRefreshSchema,
  ingestRepositorySchema,
  ingestTokenCreatedSchema,
  type AddIngestRepository,
  observationPageSchema,
  type ObservationPage,
  pipelineNoticeViewSchema,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type PipelineNoticeView,
} from '@env/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { z } from 'zod';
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
 * Uma página dos deploys recentes. Enquanto a pedida não chega, a anterior continua na tela
 * (`isPlaceholderData`), para a lista não piscar nem encolher.
 */
export function useDeployObservations(page: number) {
  const { userId, queryClient } = useNoticeCache();
  const { slug } = useProject();
  const query = useQuery({
    queryKey: queryKeys.deployObservations(userId, slug, page),
    queryFn: async ({ signal }) => {
      try {
        const path = `/projects/${slug}/deploy-observations?page=${page}`;
        return await apiFetch(path, observationPageSchema, { signal });
      } catch (error) {
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
        }
        throw error;
      }
    },
    placeholderData: keepPreviousData,
    enabled: userId !== null,
  });
  // Uma página que falhou não mostra outra no lugar, nem durante a nova tentativa.
  const failedToLoad = query.errorUpdateCount > 0 && (!query.data || query.isPlaceholderData);
  // A API respondeu outra página (a pedida passa do fim): a resposta vai para o número dela, e o
  // pedido é esquecido, para nenhum número guardar os dados de outro.
  const adopt = useCallback(
    (answer: ObservationPage) => {
      queryClient.setQueryData(queryKeys.deployObservations(userId, slug, answer.page), answer);
      queryClient.removeQueries({
        queryKey: queryKeys.deployObservations(userId, slug, page),
        exact: true,
      });
    },
    [queryClient, userId, slug, page],
  );
  return { ...query, failedToLoad, adopt };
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
 * "Atualizar agora": roda a regra do merge e lê já os deploys do projeto na plataforma de código. A
 * resposta traz o estado novo da leitura, o que foi liberado e o que falhou; as observações novas
 * chegam na consulta, refeita em seguida.
 */
export function useRefreshReading() {
  const { userId, queryKey, queryClient } = useNoticeCache();
  const { slug } = useProject();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${slug}/deploy-reading/refresh`, codeRefreshSchema, {
        method: 'POST',
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async ({ available, services }) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PipelineNoticeView>(queryKey, (data) =>
        data ? { ...data, reading: { available, services } } : data,
      );
      void queryClient.invalidateQueries({ queryKey });
      // Um ambiente pode ter sido liberado, ou recebido um deploy.
      void queryClient.invalidateQueries({ queryKey: queryKeys.board(userId, slug) });
    },
    onError: (error) => {
      if (isNotFound(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
      }
    },
  });
}

/** Autoriza um repositório a avisar o projeto. `done` roda quando a API aceita. */
export function useAddRepository(done: () => void) {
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
}

/** Retira a autorização de um repositório (vale na hora). `done` roda quando a API aceita. */
export function useRemoveRepository(id: string, done: () => void) {
  const { queryKey, path, queryClient } = useNoticeCache();
  return useMutation({
    mutationFn: () => apiFetch(`${path}/repositories/${id}`, z.undefined(), { method: 'DELETE' }),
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
}
