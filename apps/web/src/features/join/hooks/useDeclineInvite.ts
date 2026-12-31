import { receivedInviteSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isStale } from '../utils/functions';
import { useJoinCache } from './useJoinCache';

/** Recusa o convite: ele sai da lista. */
export const useDeclineInvite = (id: string) => {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/me/invites/${id}/decline`, receivedInviteSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.removeInvite(id);
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
