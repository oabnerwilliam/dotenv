import { pendingInviteSchema, type InviteInput, type PendingInvite } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { useMembersCache } from './useMembersCache';

export const useInvite = (done: () => void) => {
  const cache = useMembersCache();
  return useMutation({
    mutationFn: (input: InviteInput) =>
      apiFetch('/invites', pendingInviteSchema, withBody('POST', input)),
    networkMode: 'always',
    onSuccess: async (invite: PendingInvite) => {
      // Os pendentes vêm da API por data de criação: o novo vai para o fim.
      await cache.write((data) => ({
        ...data,
        invites: [...data.invites.filter(({ id }) => id !== invite.id), invite],
      }));
      done();
      cache.refresh();
    },
  });
};
