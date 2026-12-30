import type { BoardRefresh, EnvStatus } from '@env/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import { displayError } from '../../../lib/mutations';
import type { RequestedRefresh, StatusLineProps } from '../utils/types';
import { useBoardRefresh } from './useBoardRefresh';

/** A lógica da linha de status: o destaque das colunas e o botão atualizar. */
export const useStatusLine = ({
  query,
  highlighted,
  onHighlight,
}: Pick<StatusLineProps, 'query' | 'highlighted' | 'onHighlight'>) => {
  // Admin confere as plataformas antes de buscar o board; membro só busca.
  const isAdmin = useMember()?.role === 'admin';
  const { mutateAsync } = useBoardRefresh();
  // Só a atualização pedida pela pessoa é anunciada. `doneAt` guarda a resposta anunciada: quando
  // uma busca automática traz outra, o aviso de "atualizado" sai. O que liberou e o que falhou
  // ficam até o próximo clique.
  const [requested, setRequested] = useState<RequestedRefresh>({ running: false });
  // Uma referência, e não o estado: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const { isFetching, isError, dataUpdatedAt, refetch } = query;
  const busy = requested.running || isFetching;
  const done = !isError && requested.doneAt === dataUpdatedAt;
  const released = useMemo(() => requested.outcome?.released ?? [], [requested.outcome]);
  const failed = useMemo(() => requested.outcome?.failed ?? [], [requested.outcome]);

  const refresh = useCallback(async () => {
    if (locked.current || isFetching) return;
    locked.current = true;
    setRequested({ running: true });
    let outcome: BoardRefresh | undefined;
    let error: Error | undefined;
    if (isAdmin) {
      try {
        outcome = await mutateAsync();
      } catch (caught) {
        error = caught as Error;
      }
    }
    // Depois da conferência, uma busca automática já em andamento pode ter saído antes de uma
    // liberação: é cancelada. Sem conferência, aproveitar a que está indo basta.
    const result = await refetch({ cancelRefetch: isAdmin });
    locked.current = false;
    setRequested({
      running: false,
      doneAt: result.isError || error ? undefined : result.dataUpdatedAt,
      outcome,
      error,
    });
  }, [isAdmin, isFetching, mutateAsync, refetch]);

  /** O token pressionado solta o destaque; outro passa a valer. */
  const toggle = useCallback(
    (status: EnvStatus) => onHighlight(highlighted === status ? null : status),
    [highlighted, onHighlight],
  );

  return {
    busy,
    done,
    running: requested.running,
    released,
    failed,
    errorMessage: requested.error && displayError(requested.error).message,
    refresh,
    toggle,
  };
};
