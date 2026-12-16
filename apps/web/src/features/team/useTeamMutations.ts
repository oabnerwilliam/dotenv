// As gravações da própria equipe: aparecer na busca e sair. As duas gravam o que a API devolveu
// direto no `/me` (a tela muda na hora) e depois pedem tudo de novo, que é a palavra final.
import { meSchema, updateTeamSchema, type Me } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { forgetTeamData } from '../../lib/teamCache';
import { focusTitleOn } from '../../lib/titleFocus';

/** A resposta de `PATCH /team`. */
const updatedTeamSchema = z.object({ discoverable: z.boolean() });

/** Liga ou desliga a equipe na busca. Só admin. */
export function useSetDiscoverable() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.me(userId);

  return useMutation({
    mutationFn: (discoverable: boolean) =>
      apiFetch(
        '/team',
        updatedTeamSchema,
        withBody('PATCH', updateTeamSchema.parse({ discoverable })),
      ),
    networkMode: 'always',
    onSuccess: async ({ discoverable }) => {
      // Uma consulta em andamento traria o valor de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Me>(queryKey, (me) =>
        me?.state === 'member' ? { ...me, team: { ...me.team, discoverable } } : me,
      );
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

/**
 * Sai da equipe. A API devolve o novo `/me` (sem equipe): ele vai direto para o cache, e o guard
 * de rota leva à escolha de equipe, mesmo que a próxima consulta falhe.
 */
export function useLeaveTeam(done: () => void) {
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
}
