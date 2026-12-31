import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import type { Resource } from '../utils/types';

/** Para as gravações: o endereço na API e o cache, sem abrir outra consulta. */
export const useSettingsCache = <T>(resource: Resource) => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys[resource](userId, slug), [resource, userId, slug]);

  /** Grava no cache o que a API respondeu, para a tela mudar na hora. */
  const write = useCallback(
    async (change: (data: T) => T) => {
      // Uma consulta em andamento traria os dados de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<T>(queryKey, (data) => (data === undefined ? data : change(data)));
    },
    [queryClient, queryKey],
  );

  /**
   * Pede os dados de novo: o servidor é a palavra final. O board mostra os cadastros, então
   * é pedido junto.
   */
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey });
    const board = queryKeys.board(userId, slug);
    // Fora da tela, o cache é apagado: ao voltar, o board não mostra o de antes da mudança.
    queryClient.removeQueries({ queryKey: board, type: 'inactive' });
    // Na tela (um ambiente criado por ele), continua visível enquanto busca.
    void queryClient.invalidateQueries({ queryKey: board });
  }, [queryClient, queryKey, userId, slug]);

  /** O projeto sumiu: com a lista nova, a tela passa a "Projeto não encontrado". */
  const refreshProjects = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
  }, [queryClient, userId]);

  return { queryKey, path: `/projects/${slug}/${resource}`, write, refresh, refreshProjects };
};
