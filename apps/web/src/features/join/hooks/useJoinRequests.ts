import { joinRequestsSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useMember, useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { REQUESTS_REFRESH_MS } from '../utils/constants';

/**
 * Os pedidos de entrada que esperam um admin. Só admin consulta: para os outros a API recusa, então
 * a consulta nem sai. Quem não é admin passa `false` e recebe sempre a consulta desligada.
 */
export const useJoinRequests = () => {
  const { userId } = useSession();
  const member = useMember();
  const isAdmin = member?.role === 'admin';
  const query = useQuery({
    queryKey: queryKeys.joinRequests(userId),
    queryFn: ({ signal }) => apiFetch('/join-requests', joinRequestsSchema, { signal }),
    enabled: userId !== null && isAdmin,
    refetchInterval: REQUESTS_REFRESH_MS,
    // Já é o padrão da biblioteca; fica escrito porque é uma regra da tela.
    refetchOnWindowFocus: true,
    // Sem rede a busca tem de falhar e mostrar a faixa, em vez de ficar em pausa.
    networkMode: 'always',
    refetchOnReconnect: true,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
