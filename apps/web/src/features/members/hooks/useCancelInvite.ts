import { pendingInviteSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useMembersCache } from './useMembersCache';

export const useCancelInvite = (id: string, done: () => void) => {
  const cache = useMembersCache();
  return useMutation({
    mutationFn: () => apiFetch(`/invites/${id}`, pendingInviteSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async (cancelled) => {
      await cache.write((data) => ({
        ...data,
        invites: data.invites.filter((invite) => invite.id !== cancelled.id),
      }));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
