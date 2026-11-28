// As gravações da tela de membros. Cada uma grava a resposta da API no cache das listas (a tela
// muda na hora) e depois pede as listas e o `/me` de novo, que são a palavra final.
import {
  pendingInviteSchema,
  type InviteInput,
  type Members,
  type PendingInvite,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';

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
