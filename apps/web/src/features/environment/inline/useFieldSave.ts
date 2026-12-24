// Grava um campo do ambiente (história 30, ADR 0016). O corpo é o ambiente inteiro, montado na
// hora do envio com um só campo trocado; a disputa é conferida no campo, e não na versão da
// abertura, que sobe a cada deploy e a cada leitura do gerenciador.
import {
  editEnvironmentSchema,
  environmentViewSchema,
  needsDevToUse,
  USE_NEEDS_DEV,
  type Board,
  type EditEnvironment,
  type EnvironmentView,
} from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ApiError, apiFetch, WRITE_TIMEOUT_MESSAGE } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { isGone, isVersionConflict, withBody } from '../../../lib/mutations';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/ProjectScope';
import { toEditValues } from '../editValues';
import { readField, sameValue, writeField, type FieldId } from './editableFields';

export type SaveOutcome =
  | { status: 'saved' }
  /** Outra pessoa mudou o mesmo campo: nada foi gravado. */
  | { status: 'taken'; current: unknown }
  | { status: 'failed'; message: string };

/** `seen`: o valor que a pessoa viu quando o editor abriu. */
export type SaveField = (field: FieldId, seen: unknown, next: unknown) => Promise<SaveOutcome>;

export const SAVE_FAILED = 'Não foi possível salvar. Confira sua conexão e tente de novo.';

const NO_BRANCH = 'Este serviço está sem branch. Informe a branch antes da data.';

const SAVED: SaveOutcome = { status: 'saved' };
const failed = (message: string): SaveOutcome => ({ status: 'failed', message });

/** O texto que o campo mostra: o do próprio campo, o do prazo ou o da recusa. */
function failureMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return SAVE_FAILED;
  const [fieldMessage] = Object.values(error.fields ?? {});
  if (fieldMessage) return fieldMessage;
  if (error.message === WRITE_TIMEOUT_MESSAGE) return error.message;
  return error.status >= 400 && error.status < 500 ? error.message : SAVE_FAILED;
}

export function useFieldSave(
  environment: EnvironmentView,
  onReload: () => Promise<EnvironmentView | undefined>,
): SaveField {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const boardKey = queryKeys.board(userId, slug);

  const send = (input: EditEnvironment) =>
    apiFetch(
      `/projects/${slug}/environments/${environment.slug}/details`,
      environmentViewSchema,
      withBody('PATCH', input),
    );

  async function attempt(
    current: EnvironmentView,
    { field, seen, next }: { field: FieldId; seen: unknown; next: unknown },
    retried: boolean,
  ): Promise<SaveOutcome> {
    const now = readField(current, field);
    if (sameValue(field, now, next)) return SAVED;
    // Outra pessoa apagou a branch com a data aberta: a API descartaria a data e diria que salvou.
    if (
      field.kind === 'deployedAt' &&
      next !== null &&
      !readField(current, { kind: 'branch', serviceId: field.serviceId })
    ) {
      return failed(NO_BRANCH);
    }
    if (!sameValue(field, now, seen)) return { status: 'taken', current: now };

    const parsed = editEnvironmentSchema.safeParse(writeField(toEditValues(current), field, next));
    if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? SAVE_FAILED);
    // Depende do ambiente gravado, e por isso o schema não sabe. A API repete a conferência.
    if (needsDevToUse(current.usage, parsed.data.usage, parsed.data.devName)) {
      return failed(USE_NEEDS_DEV);
    }

    try {
      const saved = await send(parsed.data);
      // Antes de terminar: o próximo da fila monta o corpo com isto.
      queryClient.setQueryData<Board>(
        boardKey,
        (board) =>
          board && {
            ...board,
            environments: board.environments.map((item) => (item.id === saved.id ? saved : item)),
          },
      );
      void queryClient.invalidateQueries({ queryKey: boardKey });
      return SAVED;
    } catch (error) {
      // O board estava atrasado: busca de novo, confere o campo outra vez e reenvia uma vez só.
      if (!retried && isVersionConflict(error)) {
        const fresh = await onReload();
        if (fresh) return attempt(fresh, { field, seen, next }, true);
      }
      throw error;
    }
  }

  const { mutateAsync } = useMutation({
    mutationFn: async (change: { field: FieldId; seen: unknown; next: unknown }) => {
      if (sameValue(change.field, change.seen, change.next)) return SAVED;
      const board = queryClient.getQueryData<Board>(boardKey);
      const latest = board?.environments.find((item) => item.id === environment.id);
      return attempt(latest ?? environment, change, false);
    },
    // Os envios de um ambiente saem em fila: o segundo leva o que o primeiro gravou.
    scope: { id: `environment:${environment.id}` },
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onError: (error) => {
      // O ambiente sumiu (arquivado por outra pessoa): o board novo leva a "não encontrado".
      if (isGone(error)) void queryClient.invalidateQueries({ queryKey: boardKey });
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
}
