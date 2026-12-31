import { providerListSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

/** As plataformas disponíveis; a lista vem da API, a tela não conhece nome de marca. */
export const useProviders = () => {
  const { userId } = useSession();
  return useQuery({
    queryKey: queryKeys.providers(userId),
    queryFn: ({ signal }) => apiFetch('/connection-providers', providerListSchema, { signal }),
    enabled: userId !== null,
    staleTime: 5 * 60_000,
  });
};
