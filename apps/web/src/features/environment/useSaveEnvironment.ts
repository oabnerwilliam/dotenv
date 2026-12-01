// Gravar a edição de um ambiente. No sucesso, a resposta da API entra no cache do board (a tela
// muda com ela) e o board é pedido de novo, que é a palavra final.
import {
  environmentViewSchema,
  type Board,
  type EditEnvironment,
  type EnvironmentView,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';

export function useSaveEnvironment(environment: EnvironmentView) {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const boardKey = queryKeys.board(userId, slug);

  return useMutation({
    mutationFn: (input: EditEnvironment) =>
      apiFetch(
        `/projects/${slug}/environments/${environment.slug}/details`,
        environmentViewSchema,
        withBody('PATCH', input),
      ),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: (saved) => {
      queryClient.setQueryData<Board>(
        boardKey,
        (board) =>
          board && {
            ...board,
            environments: board.environments.map((item) => (item.id === saved.id ? saved : item)),
          },
      );
      void queryClient.invalidateQueries({ queryKey: boardKey });
    },
    onError: (error) => {
      // O ambiente sumiu (arquivado por outra pessoa): o board novo leva à tela de "não encontrado".
      if (isGone(error)) void queryClient.invalidateQueries({ queryKey: boardKey });
    },
  });
}
