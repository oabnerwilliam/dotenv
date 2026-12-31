// As gravações da tela de membros. Cada uma grava a resposta da API no cache das listas (a tela
// muda na hora) e depois pede as listas e o `/me` de novo, que são a palavra final.
// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.
// `done` roda com o cache já gravado, mesmo que quem pediu tenha saído da tela.
import type { Members } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';

export const useMembersCache = () => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.members(userId), [userId]);

  const write = useCallback(
    async (change: (data: Members) => Members) => {
      // Uma consulta em andamento traria as listas de antes e apagaria o que vamos gravar.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Members>(queryKey, (data) => data && change(data));
    },
    [queryClient, queryKey],
  );
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
  }, [queryClient, queryKey, userId]);

  return { write, refresh };
};
