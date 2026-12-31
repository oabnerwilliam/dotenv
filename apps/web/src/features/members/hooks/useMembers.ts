import { membersSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

/** Os membros da equipe e os convites pendentes. */
export const useMembers = () => {
  const { userId } = useSession();
  const query = useQuery({
    queryKey: queryKeys.members(userId),
    queryFn: ({ signal }) => apiFetch('/members', membersSchema, { signal }),
    enabled: userId !== null,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
