import { ownJoinRequestSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isStale } from '../utils/functions';
import { useJoinCache } from './useJoinCache';

/** Cancela o pedido pendente da própria pessoa. */
export const useCancelJoinRequest = (id: string) => {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: () => apiFetch(`/join-requests/${id}`, ownJoinRequestSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.setMe((me) => (me?.state === 'no_team' ? { ...me, joinRequest: null } : me));
      cache.refresh();
    },
    // 404 ou 409 (já aprovado): o `/me` diz o que aconteceu.
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
