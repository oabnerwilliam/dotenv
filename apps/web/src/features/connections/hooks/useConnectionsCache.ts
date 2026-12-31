// Cada gravação põe a resposta da API no cache da lista (a tela muda com ela) e depois pede a
// lista de novo, que é a palavra final.
import type { ConnectionView } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

export const useConnectionsCache = () => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.connections(userId), [userId]);

  const write = useCallback(
    async (change: (data: ConnectionView[]) => ConnectionView[]) => {
      // Uma consulta em andamento traria a lista de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<ConnectionView[]>(queryKey, (data) => data && change(data));
    },
    [queryClient, queryKey],
  );
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  return { write, refresh };
};
