import { joinRequestSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useRequestsCache } from './useRequestsCache';

/** Recusa o pedido. Nenhum aviso é enviado à pessoa. */
export const useRejectRequest = (id: string, done: () => void) => {
  const cache = useRequestsCache();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/join-requests/${id}/reject`, joinRequestSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.remove(id);
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
