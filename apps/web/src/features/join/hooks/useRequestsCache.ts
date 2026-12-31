// As decisões do admin sobre um pedido de entrada. Cada uma tira o pedido da lista na hora e pede
// de novo a lista de pedidos, os membros e o `/me`, que são a palavra final.
import type { JoinRequest } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

export const useRequestsCache = () => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.joinRequests(userId), [userId]);

  const remove = useCallback(
    async (id: string) => {
      // Uma consulta em andamento traria a lista de antes e traria o pedido de volta.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<JoinRequest[]>(queryKey, (list) =>
        list?.filter((request) => request.id !== id),
      );
    },
    [queryClient, queryKey],
  );
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey });
    // Aprovar cria um membro; os dois jeitos mudam o que o menu e os convites mostram.
    void queryClient.invalidateQueries({ queryKey: queryKeys.members(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
  }, [queryClient, queryKey, userId]);

  return { remove, refresh };
};
