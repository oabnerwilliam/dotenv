import { environmentSuggestionsSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, SLOW_REQUEST_TIMEOUT_MS } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';

/** Os ambientes que a plataforma tem nos repositórios dos serviços. Sempre lidos na abertura. */
export const useEnvironmentSuggestions = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  return useQuery({
    queryKey: queryKeys.importEnvironments(userId, slug),
    queryFn: ({ signal }) =>
      apiFetch(`/projects/${slug}/import/environments`, environmentSuggestionsSchema, {
        signal,
        // A API lê os repositórios em lotes, e uma plataforma lenta passa dos 30 s.
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    enabled: userId !== null,
    // A plataforma pode ter mudado, e cada leitura gasta requisições dela: nada de cache nem de
    // nova tentativa automática (o botão "Tentar de novo" decide).
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
};
