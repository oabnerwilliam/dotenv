// As decisões do admin sobre um pedido de entrada. Cada uma tira o pedido da lista na hora e pede
// de novo a lista de pedidos, os membros e o `/me`, que são a palavra final.
import { joinRequestSchema, type ApproveJoinRequestInput, type JoinRequest } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';

function useRequestsCache() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.joinRequests(userId);

  return {
    async remove(id: string) {
      // Uma consulta em andamento traria a lista de antes e traria o pedido de volta.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<JoinRequest[]>(queryKey, (list) =>
        list?.filter((request) => request.id !== id),
      );
    },
    refresh() {
      void queryClient.invalidateQueries({ queryKey });
      // Aprovar cria um membro; os dois jeitos mudam o que o menu e os convites mostram.
      void queryClient.invalidateQueries({ queryKey: queryKeys.members(userId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
    },
  };
}

/** Aprova o pedido com o papel escolhido: a pessoa vira membro. */
export function useApproveRequest(id: string, done: () => void) {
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
}

/** Recusa o pedido. Nenhum aviso é enviado à pessoa. */
export function useRejectRequest(id: string, done: () => void) {
  const cache = useRequestsCache();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/join-requests/${id}/reject`, joinRequestSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.remove(id);
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}
