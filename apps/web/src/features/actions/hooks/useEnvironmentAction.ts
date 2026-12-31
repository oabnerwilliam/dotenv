// Reservar, liberar, usar, bloquear, desbloquear, dispensar o aviso de deploy e restaurar um serviço: o pedido à API e o que a tela faz com a resposta. No sucesso, o
// ambiente novo entra no cache do board e o board é pedido de novo (a palavra final). Se o
// ambiente mudou enquanto a pessoa decidia (`STATE_CHANGED`), o board é atualizado e a tela
// avisa; repetir o pedido não adianta.
import { environmentViewSchema, type Board } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { isGone, withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import type { ActionCallbacks, ActionPath, ActionTarget } from '../utils/types';

export const useEnvironmentAction = <Input extends object>(
  environment: ActionTarget,
  action: ActionPath,
  { onDone, onChanged }: ActionCallbacks,
) => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const boardKey = queryKeys.board(userId, slug);

  return useMutation({
    mutationFn: (input: Input) =>
      apiFetch(
        `/projects/${slug}/environments/${environment.slug}/${action}`,
        environmentViewSchema,
        withBody('POST', input),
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
      onDone?.(saved);
    },
    onError: (error) => {
      // Mudou por fora ou sumiu: o board novo mostra como está agora.
      if (isGone(error)) void queryClient.invalidateQueries({ queryKey: boardKey });
      if (error instanceof ApiError && error.code === 'STATE_CHANGED') onChanged();
    },
  });
};
