// A busca de tickets na conexão de tarefas do projeto, enquanto a pessoa digita. É só uma ajuda:
// digitar a chave continua valendo quando a busca não existe ou falha.
import { ticketSearchSchema, type TrackerTicket } from '@env/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useProject } from '../projects/hooks/useProject';
import { useProjectConnections } from '../projects/hooks/useProjectConnections';

const WAIT_MS = 300;
// A mesma lista vazia a cada render: quem compara a lista por identidade não vê "lista nova".
const NONE: TrackerTicket[] = [];
export const SEARCH_MIN = 2;

export type TicketSearchState = {
  /** O projeto tem conexão de tarefas e a plataforma dela busca tickets. */
  searchable: boolean;
  /** O texto que a lista mostra (já com a espera). */
  query: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  tickets: TrackerTicket[];
};

/** `active`: a lista está aberta. Fechada, nada é pedido. */
export function useTicketSearch(text: string, active: boolean): TicketSearchState {
  const { userId } = useSession();
  const { slug } = useProject();
  const hasTracker = useProjectConnections().data?.tracker != null;
  const typed = text.trim();
  const query = useDebouncedValue(typed, WAIT_MS);
  // Uma vez que a API disse "sem busca", o campo fica de texto simples e o texto novo não é
  // mais enviado.
  const [noSearch, setNoSearch] = useState(false);
  const enabled =
    !noSearch && userId !== null && hasTracker && active && query.length >= SEARCH_MIN;
  const result = useQuery({
    queryKey: queryKeys.ticketSearch(userId, slug, query),
    queryFn: ({ signal }) =>
      apiFetch(`/projects/${slug}/tickets?q=${encodeURIComponent(query)}`, ticketSearchSchema, {
        signal,
      }),
    enabled,
    staleTime: 30_000,
    // Enquanto a próxima busca não chega, vale a resposta anterior: um "sem busca" da plataforma
    // não pisca de volta para combobox a cada texto novo.
    placeholderData: keepPreviousData,
    // Uma recusa da plataforma não melhora na hora: a pessoa digita.
    retry: false,
  });
  // A API diz que a plataforma não tem busca: daí em diante o campo é o de texto simples.
  const unavailable = result.data?.available === false;
  const searchable = hasTracker && !noSearch && !unavailable;
  // Guardado durante o render, como o React recomenda para "informação de renders anteriores".
  if (unavailable && !noSearch) setNoSearch(true);
  const waiting = typed !== query || result.isFetching;
  let status: TicketSearchState['status'] = 'idle';
  if (typed.length >= SEARCH_MIN) {
    if (waiting) status = 'loading';
    else if (result.isError) status = 'error';
    else if (result.data) status = 'ready';
  }
  return { searchable, query: typed, status, tickets: result.data?.tickets ?? NONE };
}
