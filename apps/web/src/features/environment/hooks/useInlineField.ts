import { useCallback, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import { fieldControl } from '../utils/functions';
import type { FieldHandle, InlineFieldProps } from '../utils/types';
import { useEditorFocus } from './useEditorFocus';
import { useFieldEdit } from './useFieldEdit';
import { useInlineEdits } from './useInlineEdits';
import { useLeaveSave } from './useLeaveSave';
import { useRegisterField } from './useRegisterField';

export const useInlineField = <T>({
  field,
  value,
  describe,
  onEditingChange,
}: InlineFieldProps<T>) => {
  const { save, register } = useInlineEdits();
  const id = useId();
  const problemId = `${id}-problem`;
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { edit, status, liveRef, inflightRef, giveBackRef, update, close, commit, flush } =
    useFieldEdit<T>(field, save, box);

  const latest = useMemo<FieldHandle>(
    () => ({
      isOpen: () => liveRef.current.edit !== null,
      flush,
      focus: () => fieldControl(box.current)?.focus(),
    }),
    [flush, liveRef],
  );
  const handleRef = useRegisterField(register, latest);
  const editing = edit !== null;
  useEditorFocus(editing, box, button, giveBackRef, onEditingChange);
  const onBlur = useLeaveSave(editing, box, liveRef, handleRef);

  // Na captura: quando o Esc fecha uma lista, o campo de dentro ainda a tem aberta.
  const onEscape = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Escape') return;
      if ((event.target as HTMLElement).getAttribute('data-popup-open') === 'true') return;
      // Um envio em andamento não se desfaz.
      if (!inflightRef.current) close(true);
    },
    [close, inflightRef],
  );
  const onEnter = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing) return;
      // Enter num botão é o clique dele.
      if (!(event.target instanceof HTMLInputElement)) return;
      event.preventDefault();
      const current = liveRef.current.edit;
      if (current) void commit(current.draft, true);
    },
    [commit, liveRef],
  );

  const open = useCallback(
    () => update({ draft: value, seen: value }, { status: 'idle' }),
    [update, value],
  );
  const sending = status.status === 'sending';
  const setDraft = useCallback(
    (draft: T) => {
      if (!sending && edit) update({ draft, seen: edit.seen }, { status: 'idle' });
    },
    [sending, edit, update],
  );
  const pick = useCallback((chosen: T) => void commit(chosen, true), [commit]);

  // O foco sai do botão antes de ele sumir, sem que isso conte como sair do campo.
  const again = useCallback(
    (seen: T) => {
      if (!edit) return;
      fieldControl(box.current)?.focus();
      update({ draft: edit.draft, seen }, { status: 'idle' });
      void commit(edit.draft, true);
    },
    [edit, update, commit],
  );
  const retry = useCallback(() => {
    if (edit) again(edit.seen);
  }, [edit, again]);
  // O valor da outra pessoa, na disputa. Desestruturado: um campo chamado `current` parece uma
  // referência ao lint.
  const { current: theirs } = status.status === 'taken' ? status : { current: undefined };
  const taken = status.status === 'taken';
  // Gravar por cima do valor novo, que agora a pessoa viu.
  const saveMine = useCallback(() => {
    if (taken) again(theirs as T);
  }, [taken, theirs, again]);
  const discard = useCallback(() => close(true), [close]);

  const failureText = status.status === 'failed' ? status.message : null;
  const takenText = taken ? describe(theirs as T) : null;
  const invalid = failureText !== null;
  const describedBy = failureText !== null || takenText !== null ? problemId : undefined;

  return {
    edit,
    box,
    button,
    problemId,
    sending,
    invalid,
    describedBy,
    failureText,
    takenText,
    open,
    onBlur,
    onEscape,
    onEnter,
    setDraft,
    pick,
    retry,
    saveMine,
    discard,
  };
};
