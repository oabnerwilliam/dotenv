// Consultar, criar, editar e remover conexões da equipe. Cada gravação põe a resposta da API no
// cache da lista (a tela muda com ela) e depois pede a lista de novo, que é a palavra final.
import {
  connectionListSchema,
  connectionViewSchema,
  providerListSchema,
  type ConnectionCreate,
  type ConnectionUpdate,
  type ConnectionView,
} from '@env/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';

/** As conexões da equipe, por nome. */
export function useConnections() {
  const { userId } = useSession();
  const query = useQuery({
    queryKey: queryKeys.connections(userId),
    queryFn: ({ signal }) => apiFetch('/connections', connectionListSchema, { signal }),
    enabled: userId !== null,
  });
  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
}

/** As plataformas disponíveis; a lista vem da API, a tela não conhece nome de marca. */
export function useProviders() {
  const { userId } = useSession();
  return useQuery({
    queryKey: queryKeys.providers(userId),
    queryFn: ({ signal }) => apiFetch('/connection-providers', providerListSchema, { signal }),
    enabled: userId !== null,
    staleTime: 5 * 60_000,
  });
}

function useConnectionsCache() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.connections(userId);

  return {
    async write(change: (data: ConnectionView[]) => ConnectionView[]) {
      // Uma consulta em andamento traria a lista de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<ConnectionView[]>(queryKey, (data) => data && change(data));
    },
    refresh() {
      void queryClient.invalidateQueries({ queryKey });
    },
  };
}

/** 404 (outra pessoa removeu) ou 409 (nome repetido): a lista da tela está velha. */
const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

const byName = (a: ConnectionView, b: ConnectionView) => a.name.localeCompare(b.name, 'pt-BR');

// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.

/** Sem `id`, cria; com ele, edita. `done` roda com o cache já gravado. */
export function useSaveConnection(id: string | undefined, done: () => void) {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: (input: ConnectionCreate | ConnectionUpdate) =>
      id === undefined
        ? apiFetch('/connections', connectionViewSchema, withBody('POST', input))
        : apiFetch(`/connections/${id}`, connectionViewSchema, withBody('PATCH', input)),
    networkMode: 'always',
    onSuccess: async (saved) => {
      await cache.write((list) =>
        [...list.filter((connection) => connection.id !== saved.id), saved].sort(byName),
      );
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
}

export function useRemoveConnection(id: string, done: () => void) {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: () => apiFetch(`/connections/${id}`, connectionViewSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async (removed) => {
      await cache.write((list) => list.filter((connection) => connection.id !== removed.id));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}

/** Pede à API que teste o token na plataforma. A resposta traz o novo estado, que entra na lista. */
export function useTestConnection(id: string) {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: () => apiFetch(`/connections/${id}/test`, connectionViewSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async (tested) => {
      await cache.write((list) =>
        list.map((connection) => (connection.id === tested.id ? tested : connection)),
      );
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}
