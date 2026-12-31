import { connectionListSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

/** As conexões da equipe, por nome. */
export const useConnections = () => {
  const { userId } = useSession();
  const query = useQuery({
    queryKey: queryKeys.connections(userId),
    queryFn: ({ signal }) => apiFetch('/connections', connectionListSchema, { signal }),
    enabled: userId !== null,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
