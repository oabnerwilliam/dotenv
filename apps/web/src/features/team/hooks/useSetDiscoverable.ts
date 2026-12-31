// As gravações da própria equipe (aparecer na busca e sair) gravam o que a API devolveu direto no
// `/me` (a tela muda na hora) e depois pedem tudo de novo, que é a palavra final.
import { updateTeamSchema, type Me } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { updatedTeamSchema } from '../utils/constants';

/** Liga ou desliga a equipe na busca. Só admin. */
export const useSetDiscoverable = () => {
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
};
