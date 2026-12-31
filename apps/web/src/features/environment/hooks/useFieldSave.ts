// Grava um campo do ambiente (história 30, ADR 0016). O corpo é o ambiente inteiro, montado na
// hora do envio com um só campo trocado (`attemptSave`).
import { environmentViewSchema, type Board, type EnvironmentView } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { isGone, withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';
import { SAVED } from '../utils/constants';
import { attemptSave, failed, failureMessage, sameValue } from '../utils/functions';
import type { FieldChange, ReloadEnvironment, SaveDeps, SaveField } from '../utils/types';

export const useFieldSave = (
  environment: EnvironmentView,
  onReload: ReloadEnvironment,
): SaveField => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: async (change: FieldChange) => {
      if (sameValue(change.field, change.seen, change.next)) return SAVED;
      const boardKey = queryKeys.board(userId, slug);
      const board = queryClient.getQueryData<Board>(boardKey);
      const latest = board?.environments.find((item) => item.id === environment.id);
      const deps: SaveDeps = {
        send: (body) =>
          apiFetch(
            `/projects/${slug}/environments/${environment.slug}/details`,
            environmentViewSchema,
            withBody('PATCH', body),
          ),
        store: (saved) => {
          queryClient.setQueryData<Board>(
            boardKey,
            (old) =>
              old && {
                ...old,
                environments: old.environments.map((item) => (item.id === saved.id ? saved : item)),
              },
          );
          void queryClient.invalidateQueries({ queryKey: boardKey });
        },
        reload: onReload,
      };
      return attemptSave(deps, latest ?? environment, change);
    },
    // Os envios de um ambiente saem em fila: o segundo leva o que o primeiro gravou.
    scope: { id: `environment:${environment.id}` },
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onError: (error) => {
      // O ambiente sumiu (arquivado por outra pessoa): o board novo leva a "não encontrado".
      if (isGone(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.board(userId, slug) });
      }
    },
  });

  return useCallback<SaveField>(
    async (field, seen, next) => {
      try {
        return await mutateAsync({ field, seen, next });
      } catch (error) {
        return failed(failureMessage(error));
      }
    },
    [mutateAsync],
  );
};
