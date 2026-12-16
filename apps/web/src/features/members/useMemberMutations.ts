// As gravações da tela de membros. Cada uma grava a resposta da API no cache das listas (a tela
// muda na hora) e depois pede as listas e o `/me` de novo, que são a palavra final.
import {
  memberSchema,
  pendingInviteSchema,
  type InviteInput,
  type Me,
  type Member,
  type Members,
  type PendingInvite,
  type Role,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { justLeft } from '../../lib/noTeam';
import { queryKeys } from '../../lib/queryKeys';
import { forgetTeamData } from '../../lib/teamCache';
import { focusTitleOn } from '../../lib/titleFocus';

function useMembersCache() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.members(userId);

  return {
    async write(change: (data: Members) => Members) {
      // Uma consulta em andamento traria as listas de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Members>(queryKey, (data) => data && change(data));
    },
    refresh() {
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
    },
  };
}

// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.
// `done` roda com o cache já gravado, mesmo que quem pediu tenha saído da tela.

export function useInvite(done: () => void) {
  const cache = useMembersCache();
  return useMutation({
    mutationFn: (input: InviteInput) =>
      apiFetch('/invites', pendingInviteSchema, withBody('POST', input)),
    networkMode: 'always',
    onSuccess: async (invite: PendingInvite) => {
      // Os pendentes vêm da API por data de criação: o novo vai para o fim.
      await cache.write((data) => ({
        ...data,
        invites: [...data.invites.filter(({ id }) => id !== invite.id), invite],
      }));
      done();
      cache.refresh();
    },
  });
}

export function useCancelInvite(id: string, done: () => void) {
  const cache = useMembersCache();
  return useMutation({
    mutationFn: () => apiFetch(`/invites/${id}`, pendingInviteSchema, { method: 'DELETE' }),
    networkMode: 'always',
    onSuccess: async (cancelled) => {
      await cache.write((data) => ({
        ...data,
        invites: data.invites.filter((invite) => invite.id !== cancelled.id),
      }));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}

/**
 * Com `self`, a pessoa está saindo: não há listas a atualizar. O novo `/me` vai direto para o
 * cache, e o guard de rota leva a "sem permissão" mesmo que a próxima consulta falhe.
 */
export function useRemoveMember(id: string, self: boolean, done: () => void) {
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
}

export function useChangeRole(id: string, self: boolean, done: () => void) {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const cache = useMembersCache();
  return useMutation({
    mutationFn: (role: Role) =>
      apiFetch(`/members/${id}`, memberSchema, withBody('PATCH', { role })),
    networkMode: 'always',
    onSuccess: async (changed) => {
      await cache.write((data) => ({
        ...data,
        members: data.members.map((member) => (member.id === changed.id ? changed : member)),
      }));
      if (self) {
        // Quem se rebaixa perde as ações na hora, sem esperar o `/me` responder.
        const queryKey = queryKeys.me(userId);
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<Me>(queryKey, (me) =>
          me?.state === 'member' ? { ...me, role: changed.role } : me,
        );
      }
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}
