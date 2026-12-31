import { memberSchema, type Me, type Role } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { isGone, withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useMembersCache } from './useMembersCache';

export const useChangeRole = (id: string, self: boolean, done: () => void) => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const cache = useMembersCache();
  return useMutation({
    mutationFn: (role: Role) =>
      apiFetch(`/members/${id}`, memberSchema, withBody('PATCH', { role })),
    networkMode: 'always',
    onSuccess: async (changed) => {
      await cache.write((data) => ({
        ...data,
        members: data.members.map((member) => (member.id === changed.id ? changed : member)),
      }));
      if (self) {
        // Quem se rebaixa perde as ações na hora, sem esperar o `/me` responder.
        const queryKey = queryKeys.me(userId);
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<Me>(queryKey, (me) =>
          me?.state === 'member' ? { ...me, role: changed.role } : me,
        );
      }
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
