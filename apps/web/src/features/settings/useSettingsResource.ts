// A consulta e o cache de uma configuração do projeto (serviços, ambientes ou regras).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ZodType } from 'zod';
import { apiFetch, isNotFound } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';

type Resource = 'services' | 'environments' | 'rules';

/** Para as gravações: o endereço na API e o cache, sem abrir outra consulta. */
export function useSettingsCache<T>(resource: Resource) {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const queryKey = queryKeys[resource](userId, slug);

  return {
    queryKey,
    path: `/projects/${slug}/${resource}`,
    /** Grava no cache o que a API respondeu, para a tela mudar na hora. */
    async write(change: (data: T) => T) {
      // Uma consulta em andamento traria os dados de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<T>(queryKey, (data) => (data === undefined ? data : change(data)));
    },
    /**
     * Pede os dados de novo: o servidor é a palavra final. O board mostra os cadastros, então
     * é pedido junto.
     */
    refresh() {
      void queryClient.invalidateQueries({ queryKey });
      const board = queryKeys.board(userId, slug);
      // Fora da tela, o cache é apagado: ao voltar, o board não mostra o de antes da mudança.
      queryClient.removeQueries({ queryKey: board, type: 'inactive' });
      // Na tela (um ambiente criado por ele), continua visível enquanto busca.
      void queryClient.invalidateQueries({ queryKey: board });
    },
    /** O projeto sumiu: com a lista nova, a tela passa a "Projeto não encontrado". */
    refreshProjects() {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects(userId) });
    },
  };
}

export function useSettingsQuery<T>(resource: Resource, schema: ZodType<T>) {
  const { userId } = useSession();
  const { queryKey, path, refreshProjects } = useSettingsCache<T>(resource);

  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(path, schema, { signal });
      } catch (error) {
        // Numa consulta, o único 404 possível é o do projeto.
        if (isNotFound(error)) refreshProjects();
        throw error;
      }
    },
    enabled: userId !== null,
  });

  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
}
