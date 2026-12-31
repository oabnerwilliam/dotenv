// Os repositórios da conexão de código do projeto, lidos da plataforma pela API. É só uma ajuda:
// a tela segue funcionando quando a lista não vem (sem conexão, plataforma fora do ar, limite).
import { repositoryListSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import type { Repositories } from '../utils/types';

export const useRepositories = (): Repositories => {
  const { userId } = useSession();
  const { slug } = useProject();
  // Sem conexão de código não há o que pedir (a API responderia com conflito).
  const hasConnection = useProjectConnections().data?.code != null;
  const query = useQuery({
    queryKey: queryKeys.repositories(userId, slug),
    queryFn: ({ signal }) =>
      apiFetch(`/projects/${slug}/repositories`, repositoryListSchema, { signal }),
    enabled: userId !== null && hasConnection,
    // A API já guarda a lista por um minuto; aqui ela só não é pedida a cada abertura do modal.
    staleTime: 60_000,
    // Um conflito (token recusado, limite) não melhora na hora: não insiste.
    retry: false,
  });
  const { refetch: refetchQuery } = query;
  const repositories = useMemo(() => query.data?.repositories ?? [], [query.data]);
  const refetch = useCallback(() => void refetchQuery(), [refetchQuery]);

  return {
    loaded: !!query.data,
    failed: query.isError,
    repositories,
    complete: query.data?.complete ?? false,
    error: query.error,
    fetching: query.isFetching,
    refetch,
  };
};
