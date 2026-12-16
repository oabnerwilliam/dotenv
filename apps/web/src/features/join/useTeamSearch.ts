import { SEARCH_MIN, teamSearchSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';

/** Espera a pessoa parar de digitar antes de pedir à API. */
export const SEARCH_DELAY_MS = 350;

/** A busca de equipes por nome. Só pede com o mínimo de letras, depois de uma pausa na digitação. */
export function useTeamSearch(text: string) {
  const { userId } = useSession();
  const settled = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const ready = settled.length >= SEARCH_MIN;
  const query = useQuery({
    queryKey: queryKeys.teamSearch(userId, settled),
    queryFn: ({ signal }) =>
      apiFetch(`/teams/search?q=${encodeURIComponent(settled)}`, teamSearchSchema, { signal }),
    enabled: userId !== null && ready,
    // Nome de equipe muda pouco, e cada busca conta no limite da conta.
    staleTime: 30_000,
  });
  return {
    ...query,
    /** O texto que a busca de fato usou. */
    searched: settled,
    /** Tem texto suficiente, mas a pausa ainda não passou ou a resposta não chegou. */
    pending: text.trim().length >= SEARCH_MIN && (settled !== text.trim() || query.isFetching),
    ready,
  };
}
