import { memberSchema, type Me, type Member } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { isGone } from '../../../lib/mutations';
import { justLeft } from '../../../lib/noTeam';
import { queryKeys } from '../../../lib/queryKeys';
import { forgetTeamData } from '../../../lib/teamCache';
import { focusTitleOn } from '../../../lib/titleFocus';
import { useMembersCache } from './useMembersCache';

/**
 * Com `self`, a pessoa está saindo: não há listas a atualizar. O novo `/me` vai direto para o
 * cache, e o guard de rota leva a "sem permissão" mesmo que a próxima consulta falhe.
 */
export const useRemoveMember = (id: string, self: boolean, done: () => void) => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const cache = useMembersCache();
  return useMutation({
    mutationFn: () => apiFetch(`/members/${id}`, memberSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async (removed: Member) => {
      if (self) {
        // Antes de o guard de rota redirecionar: a tela de escolha começa no título.
        focusTitleOn('/onboarding');
        const queryKey = queryKeys.me(userId);
        // Uma consulta em andamento traria o estado antigo e apagaria o que vamos gravar.
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<Me>(queryKey, justLeft(removed.email));
        forgetTeamData(queryClient);
        // O `justLeft` é provisório: o `/me` continua sendo a palavra final, quando responder.
        void queryClient.invalidateQueries({ queryKey });
        return;
      }
      await cache.write((data) => ({
        members: data.members.filter((member) => member.id !== removed.id),
        // A API também cancela o convite pendente do mesmo e-mail.
        invites: data.invites.filter((invite) => invite.email !== removed.email),
      }));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
