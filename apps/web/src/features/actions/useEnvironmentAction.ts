// Reservar, liberar, usar, bloquear, desbloquear, dispensar o aviso de deploy e restaurar um serviço: o pedido à API e o que a tela faz com a resposta. No sucesso, o
// ambiente novo entra no cache do board e o board é pedido de novo (a palavra final). Se o
// ambiente mudou enquanto a pessoa decidia (`STATE_CHANGED`), o board é atualizado e a tela
// avisa; repetir o pedido não adianta.
import {
  environmentViewSchema,
  type Board,
  type BlockInput,
  type DismissDeployNoticeInput,
  type UnblockInput,
  type EnvironmentView,
  type ReleaseInput,
  type ReserveInput,
  type RestoreDevInput,
  type RestoreServiceInput,
  type UseInput,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { isGone, withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';

type Callbacks = {
  /** A API aceitou. O ambiente já está no cache do board. */
  onDone?: (saved: EnvironmentView) => void;
  /** O ambiente mudou por fora: quem usa fecha o modal e avisa a pessoa. */
  onChanged: () => void;
};

function useEnvironmentAction<Input extends object>(
  environment: Pick<EnvironmentView, 'slug'>,
  action:
    | 'reservation'
    | 'release'
    | 'use'
    | 'block'
    | 'unblock'
    | 'deploy-notice/dismiss'
    | `services/${string}/restore`
    | 'dev/restore',
  { onDone, onChanged }: Callbacks,
) {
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
}

export const useReserve = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<ReserveInput>(environment, 'reservation', callbacks);

export const useRelease = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<ReleaseInput>(environment, 'release', callbacks);

export const useUse = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<UseInput>(environment, 'use', callbacks);

export const useBlock = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<BlockInput>(environment, 'block', callbacks);

export const useUnblock = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<UnblockInput>(environment, 'unblock', callbacks);

/** "Foi engano": dispensa o aviso de deploy em ambiente reservado. */
export const useDismissDeployNotice = (
  environment: Pick<EnvironmentView, 'slug'>,
  callbacks: Callbacks,
) =>
  useEnvironmentAction<DismissDeployNoticeInput>(environment, 'deploy-notice/dismiss', callbacks);

/** "Restaurar": a branch e a data do serviço voltam ao último deploy detectado. */
export const useRestoreService = (
  environment: Pick<EnvironmentView, 'slug'>,
  serviceId: string,
  callbacks: Callbacks,
) =>
  useEnvironmentAction<RestoreServiceInput>(
    environment,
    `services/${encodeURIComponent(serviceId)}/restore`,
    callbacks,
  );

/** "Restaurar" o Dev: ele volta ao responsável do ticket no gerenciador de tarefas. */
export const useRestoreDev = (environment: Pick<EnvironmentView, 'slug'>, callbacks: Callbacks) =>
  useEnvironmentAction<RestoreDevInput>(environment, 'dev/restore', callbacks);

/** O que o board anuncia quando o ambiente mudou durante a decisão. */
export const STATE_CHANGED_NOTICE = 'O ambiente mudou enquanto você decidia.';
