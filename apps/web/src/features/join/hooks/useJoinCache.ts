// As gravações de quem quer entrar em uma equipe. Quem muda o estado da pessoa (aceitar um
// convite) grava o novo `/me` direto no cache, e o guard de rota leva ao board; as demais ajustam
// o `/me` e as listas e pedem tudo de novo, que é a palavra final.
import type { Me, ReceivedInvite } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { forgetTeamData as forgetTeamCache } from '../../../lib/teamCache';

export const useJoinCache = () => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const meKey = useMemo(() => queryKeys.me(userId), [userId]);
  const invitesKey = useMemo(() => queryKeys.receivedInvites(userId), [userId]);

  /** Grava o `/me` que a API devolveu, antes de qualquer nova consulta. */
  const setMe = useCallback(
    async (change: (me: Me | undefined) => Me | undefined) => {
      // Uma consulta em andamento traria o estado antigo e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey: meKey });
      queryClient.setQueryData<Me>(meKey, change);
    },
    [queryClient, meKey],
  );
  const removeInvite = useCallback(
    async (id: string) => {
      await queryClient.cancelQueries({ queryKey: invitesKey });
      queryClient.setQueryData<ReceivedInvite[]>(invitesKey, (list) =>
        list?.filter((invite) => invite.id !== id),
      );
    },
    [queryClient, invitesKey],
  );
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: meKey });
    void queryClient.invalidateQueries({ queryKey: invitesKey });
  }, [queryClient, meKey, invitesKey]);
  const forgetInvites = useCallback(() => {
    queryClient.removeQueries({ queryKey: invitesKey });
  }, [queryClient, invitesKey]);
  const forgetTeamData = useCallback(() => {
    forgetTeamCache(queryClient);
  }, [queryClient]);

  return { setMe, removeInvite, refresh, forgetInvites, forgetTeamData };
};
