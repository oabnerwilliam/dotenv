import { codeRefreshSchema, type PipelineNoticeView } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch, isNotFound, SLOW_REQUEST_TIMEOUT_MS } from '../../../lib/api';
import { queryKeys } from '../../../lib/queryKeys';
import { useNoticeCache } from './useNoticeCache';

/**
 * "Atualizar agora": roda a regra do merge e lê já os deploys do projeto na plataforma de código. A
 * resposta traz o estado novo da leitura, o que foi liberado e o que falhou; as observações novas
 * chegam na consulta, refeita em seguida.
 */
export const useRefreshReading = () => {
  const { userId, slug, queryKey, queryClient } = useNoticeCache();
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
};
