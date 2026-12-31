import { observationPageSchema, type ObservationPage } from '@env/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { apiFetch, isNotFound } from '../../../lib/api';
import { queryKeys } from '../../../lib/queryKeys';
import { useNoticeCache } from './useNoticeCache';

/**
 * Uma página dos deploys recentes. Enquanto a pedida não chega, a anterior continua na tela
 * (`isPlaceholderData`), para a lista não piscar nem encolher.
 */
export const useDeployObservations = (page: number) => {
  const { userId, slug, queryClient } = useNoticeCache();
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
};
