// Criar, renomear e arquivar projeto gravam a resposta da API no cache da lista (a tela muda na
// hora) e depois pedem a lista e o `/me` de novo, que são a palavra final.
import type { Project } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

export const useProjectsCache = () => {
  const { userId } = useSession();
  const queryClient = useQueryClient();

  const write = useCallback(
    async (change: (list: Project[]) => Project[]) => {
      const queryKey = queryKeys.projects(userId);
      // Uma consulta em andamento traria a lista de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Project[]>(queryKey, (list) => list && change(list));
    },
    [queryClient, userId],
  );

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
    // O projeto padrão do `/me` pode ter mudado.
    void queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
  }, [queryClient, userId]);

  return useMemo(() => ({ write, refresh }), [write, refresh]);
};
