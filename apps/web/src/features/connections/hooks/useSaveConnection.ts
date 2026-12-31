import { connectionViewSchema, type ConnectionCreate, type ConnectionUpdate } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { byName, isStale } from '../utils/functions';
import { useConnectionsCache } from './useConnectionsCache';

/** Sem `id`, cria; com ele, edita. `done` roda com o cache já gravado. */
export const useSaveConnection = (id: string | undefined, done: () => void) => {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: (input: ConnectionCreate | ConnectionUpdate) =>
      id === undefined
        ? apiFetch('/connections', connectionViewSchema, withBody('POST', input))
        : apiFetch(`/connections/${id}`, connectionViewSchema, withBody('PATCH', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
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
};
