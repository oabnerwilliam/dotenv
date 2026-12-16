import { joinRequestsSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useMember, useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';

/** De quanto em quanto tempo a lista (e o contador do menu) pergunta se chegou pedido novo. */
export const REQUESTS_REFRESH_MS = 60_000;

/**
 * Os pedidos de entrada que esperam um admin. Só admin consulta: para os outros a API recusa, então
 * a consulta nem sai. Quem não é admin passa `false` e recebe sempre a consulta desligada.
 */
export function useJoinRequests() {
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
}

/** Quantos pedidos esperam, para o selo do menu. Zero enquanto não souber (ou se não for admin). */
export function usePendingRequestCount(): number {
  return useJoinRequests().data?.length ?? 0;
}
