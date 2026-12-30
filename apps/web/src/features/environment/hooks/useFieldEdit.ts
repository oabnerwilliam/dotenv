// O rascunho de um campo aberto, o envio dele e o que o fecha.
import { useCallback, useRef, useState, type RefObject } from 'react';
import { INCOMPLETE } from '../utils/constants';
import { fieldControl, sameValue } from '../utils/functions';
import type {
  FieldDraft,
  FieldId,
  FieldStatus,
  FlushResult,
  LiveField,
  Problem,
  SaveField,
} from '../utils/types';

export const useFieldEdit = <T>(
  field: FieldId,
  save: SaveField,
  boxRef: RefObject<HTMLDivElement | null>,
) => {
  const [edit, setEdit] = useState<FieldDraft<T> | null>(null);
  const [status, setStatus] = useState<FieldStatus>({ status: 'idle' });
  // As mesmas duas coisas, lidas na hora: um clique no "Usar" chega antes de a tela mudar.
  const liveRef = useRef<LiveField<T>>({ edit, status });
  const inflightRef = useRef<Promise<FlushResult> | null>(null);
  // O foco volta ao valor quando a pessoa fecha pelo teclado ou por um botão, não ao sair.
  const giveBackRef = useRef(false);

  const update = useCallback((next: FieldDraft<T> | null, nextStatus: FieldStatus) => {
    liveRef.current = { edit: next, status: nextStatus };
    setEdit(next);
    setStatus(nextStatus);
  }, []);

  const close = useCallback(
    (returnFocus: boolean) => {
      giveBackRef.current = returnFocus;
      update(null, { status: 'idle' });
    },
    [update],
  );

  const commit = useCallback(
    (draft: T, returnFocus: boolean): Promise<FlushResult> => {
      if (inflightRef.current) return inflightRef.current;
      const current = liveRef.current.edit;
      if (!current) return Promise.resolve('clean');
      const target = fieldControl(boxRef.current);
      if (target instanceof HTMLInputElement && target.validity.badInput) {
        update({ ...current, draft }, { status: 'failed', message: INCOMPLETE });
        return Promise.resolve('blocked');
      }
      if (sameValue(field, draft, current.seen)) {
        close(returnFocus);
        return Promise.resolve('clean');
      }
      update({ ...current, draft }, { status: 'sending' });
      const request = save(field, current.seen, draft).then((outcome): FlushResult => {
        inflightRef.current = null;
        if (outcome.status === 'saved') {
          // Quem foi para outro controle enquanto enviava não é trazido de volta.
          const still = !document.activeElement || document.activeElement === document.body;
          close(
            returnFocus && (still || Boolean(boxRef.current?.contains(document.activeElement))),
          );
          return 'saved';
        }
        update({ ...current, draft }, outcome as Problem);
        return 'blocked';
      });
      inflightRef.current = request;
      return request;
    },
    [field, save, boxRef, update, close],
  );

  const flush = useCallback((): Promise<FlushResult> => {
    if (inflightRef.current) return inflightRef.current;
    const { edit: current, status: now } = liveRef.current;
    if (!current) return Promise.resolve('clean');
    if (now.status !== 'idle') return Promise.resolve('blocked');
    return commit(current.draft, false);
  }, [commit]);

  return { edit, status, liveRef, inflightRef, giveBackRef, update, close, commit, flush };
};
