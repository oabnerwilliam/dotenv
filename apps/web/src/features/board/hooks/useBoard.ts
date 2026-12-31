import { boardSchema } from '@env/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isNotFound } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import { REFRESH_MS } from '../utils/constants';

/**
 * O board do projeto aberto. Busca de novo a cada 30 s (com a aba visível) e ao voltar para a
 * aba. Se uma atualização falha, `data` continua com a última resposta boa.
 */
export const useBoard = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.board(userId, slug),
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(`/projects/${slug}/board`, boardSchema, { signal });
      } catch (error) {
        // O único 404 possível é o do projeto: com a lista nova, a tela passa a
        // "Projeto não encontrado".
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
        }
        throw error;
      }
    },
    enabled: userId !== null,
    refetchInterval: REFRESH_MS,
    // Já é o padrão da biblioteca; fica escrito porque é uma regra da tela.
    refetchOnWindowFocus: true,
    // Sem rede a busca tem de falhar e mostrar a faixa. No padrão ('online') ela ficaria em
    // pausa: nem dados novos, nem erro.
    networkMode: 'always',
    // Com `always` a biblioteca desliga isto por conta própria: religado, a volta da conexão
    // busca na hora.
    refetchOnReconnect: true,
  });

  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
