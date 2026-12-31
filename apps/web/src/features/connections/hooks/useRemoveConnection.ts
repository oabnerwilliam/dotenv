import { connectionViewSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useConnectionsCache } from './useConnectionsCache';

export const useRemoveConnection = (id: string, done: () => void) => {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: () => apiFetch(`/connections/${id}`, connectionViewSchema, { method: 'DELETE' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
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
};
