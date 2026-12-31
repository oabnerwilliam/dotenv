import { ownJoinRequestSchema, type OwnJoinRequest } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { isStale } from '../utils/functions';
import { useJoinCache } from './useJoinCache';

/** Pede para entrar em uma equipe da busca, pelo endereço. */
export const useRequestJoin = () => {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: (slug: string) =>
      apiFetch('/join-requests', ownJoinRequestSchema, withBody('POST', { slug })),
    networkMode: 'always',
    onSuccess: async (request: OwnJoinRequest) => {
      await cache.setMe((me) => (me?.state === 'no_team' ? { ...me, joinRequest: request } : me));
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
