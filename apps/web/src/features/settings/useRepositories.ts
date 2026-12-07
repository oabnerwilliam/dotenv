// Os repositórios da conexão de código do projeto, lidos da plataforma pela API. É só uma ajuda:
// a tela segue funcionando quando a lista não vem (sem conexão, plataforma fora do ar, limite).
import { repositoryListSchema, type RepositoryRef } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';
import { useProjectConnections } from '../projects/useProjectConnections';

export type Repositories = {
  /** A lista chegou. */
  loaded: boolean;
  /** A API respondeu com erro (ou ainda não chegou e já falhou): a tela não afirma nada. */
  failed: boolean;
  repositories: RepositoryRef[];
  /** A plataforma tem mais repositórios do que os listados: ausência na lista não prova nada. */
  complete: boolean;
  /** O erro da API (token recusado, limite...), com a mensagem em português. */
  error: Error | null;
  fetching: boolean;
  refetch: () => void;
};

export function useRepositories(): Repositories {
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
  return {
    loaded: !!query.data,
    failed: query.isError,
    repositories: query.data?.repositories ?? [],
    complete: query.data?.complete ?? false,
    error: query.error,
    fetching: query.isFetching,
    refetch: () => void query.refetch(),
  };
}
