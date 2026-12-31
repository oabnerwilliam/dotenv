import { meSchema, type Me } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isStale } from '../utils/functions';
import { useJoinCache } from './useJoinCache';

/** Aceita o convite: a pessoa vira membro, e o guard de rota a leva ao board. */
export const useAcceptInvite = (id: string) => {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: () => apiFetch(`/me/invites/${id}/accept`, meSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async (me: Me) => {
      await cache.setMe(() => me);
      cache.forgetInvites();
      // Quem vem de outra equipe não pode ver as listas dela: ver `forgetTeamData`.
      cache.forgetTeamData();
    },
    // 404 (cancelado, recusado), 409 (já tem equipe): a lista e o `/me` estão desatualizados.
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
