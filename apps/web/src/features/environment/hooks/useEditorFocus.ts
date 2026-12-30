// Ao abrir, o foco vai ao controle; ao fechar, volta ao valor, se foi a pessoa que fechou.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { fieldControl } from '../utils/functions';

export const useEditorFocus = (
  editing: boolean,
  boxRef: RefObject<HTMLDivElement | null>,
  buttonRef: RefObject<HTMLButtonElement | null>,
  giveBackRef: RefObject<boolean>,
  onEditingChange?: (editing: boolean) => void,
) => {
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    onEditingChange?.(editing);
    if (editing) {
      const target = fieldControl(boxRef.current);
      target?.focus();
      if (target instanceof HTMLInputElement && target.type === 'text') target.select();
    } else if (giveBackRef.current) {
      giveBackRef.current = false;
      buttonRef.current?.focus();
    }
    // `onEditingChange` só importa na troca, e não quando a função muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
};
