import { meSchema, type Me } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { forgetTeamData } from '../../../lib/teamCache';
import { focusTitleOn } from '../../../lib/titleFocus';

/**
 * Sai da equipe. A API devolve o novo `/me` (sem equipe): ele vai direto para o cache, e o guard
 * de rota leva à escolha de equipe, mesmo que a próxima consulta falhe.
 */
export const useLeaveTeam = (done: () => void) => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.me(userId);

  return useMutation({
    mutationFn: () => apiFetch('/team/leave', meSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async (me) => {
      // Antes de o guard de rota redirecionar: a tela de escolha começa no título.
      focusTitleOn('/onboarding');
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Me>(queryKey, me);
      forgetTeamData(queryClient);
      done();
      void queryClient.invalidateQueries({ queryKey });
    },
  });
};
