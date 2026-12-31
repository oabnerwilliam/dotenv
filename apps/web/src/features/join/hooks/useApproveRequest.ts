import { joinRequestSchema, type ApproveJoinRequestInput } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone, withBody } from '../../../lib/mutations';
import { useRequestsCache } from './useRequestsCache';

/** Aprova o pedido com o papel escolhido: a pessoa vira membro. */
export const useApproveRequest = (id: string, done: () => void) => {
  const cache = useRequestsCache();
  return useMutation({
    mutationFn: (input: ApproveJoinRequestInput) =>
      apiFetch(`/join-requests/${id}/approve`, joinRequestSchema, withBody('POST', input)),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.remove(id);
      done();
      cache.refresh();
    },
    // 404 (já decidido) ou 409 (a pessoa entrou em outra equipe, e o pedido foi cancelado).
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
