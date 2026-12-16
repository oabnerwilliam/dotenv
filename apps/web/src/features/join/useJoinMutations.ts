// As gravações de quem quer entrar em uma equipe. Quem muda o estado da pessoa (aceitar um
// convite) grava o novo `/me` direto no cache, e o guard de rota leva ao board; as demais ajustam
// o `/me` e as listas e pedem tudo de novo, que é a palavra final.
import {
  type Me,
  ownJoinRequestSchema,
  meSchema,
  receivedInviteSchema,
  type OwnJoinRequest,
  type ReceivedInvite,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { forgetTeamData } from '../../lib/teamCache';

/**
 * O que estava na tela ficou velho: o alvo sumiu (404, `STATE_CHANGED`) ou o estado da pessoa não
 * bate mais (409: já tem pedido, já tem equipe). Repetir não adianta; ler de novo, sim.
 */
const isStale = (error: unknown) =>
  isGone(error) || (error instanceof ApiError && error.status === 409);

function useJoinCache() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const meKey = queryKeys.me(userId);
  const invitesKey = queryKeys.receivedInvites(userId);

  return {
    /** Grava o `/me` que a API devolveu, antes de qualquer nova consulta. */
    async setMe(change: (me: Me | undefined) => Me | undefined) {
      // Uma consulta em andamento traria o estado antigo e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey: meKey });
      queryClient.setQueryData<Me>(meKey, change);
    },
    async removeInvite(id: string) {
      await queryClient.cancelQueries({ queryKey: invitesKey });
      queryClient.setQueryData<ReceivedInvite[]>(invitesKey, (list) =>
        list?.filter((invite) => invite.id !== id),
      );
    },
    refresh() {
      void queryClient.invalidateQueries({ queryKey: meKey });
      void queryClient.invalidateQueries({ queryKey: invitesKey });
    },
    forgetInvites() {
      queryClient.removeQueries({ queryKey: invitesKey });
    },
    forgetTeamData() {
      forgetTeamData(queryClient);
    },
  };
}

/** Aceita o convite: a pessoa vira membro, e o guard de rota a leva ao board. */
export function useAcceptInvite(id: string) {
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
}

/** Recusa o convite: ele sai da lista. */
export function useDeclineInvite(id: string) {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: () =>
      apiFetch(`/me/invites/${id}/decline`, receivedInviteSchema, { method: 'POST' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.removeInvite(id);
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
}

/** Pede para entrar em uma equipe da busca, pelo endereço. */
export function useRequestJoin() {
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
}

/** Cancela o pedido pendente da própria pessoa. */
export function useCancelJoinRequest(id: string) {
  const cache = useJoinCache();
  return useMutation({
    mutationFn: () => apiFetch(`/join-requests/${id}`, ownJoinRequestSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async () => {
      await cache.setMe((me) => (me?.state === 'no_team' ? { ...me, joinRequest: null } : me));
      cache.refresh();
    },
    // 404 ou 409 (já aprovado): o `/me` diz o que aconteceu.
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
}
