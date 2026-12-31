import { receivedInvitesSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

/** Os convites que a pessoa sem equipe recebeu, pelo e-mail dela. */
export const useReceivedInvites = () => {
  const { userId } = useSession();
  const query = useQuery({
    queryKey: queryKeys.receivedInvites(userId),
    queryFn: ({ signal }) => apiFetch('/me/invites', receivedInvitesSchema, { signal }),
    enabled: userId !== null,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
