import { useCallback, useEffect, useId, useRef, type FormEvent } from 'react';
import { isGone } from '../../../lib/mutations';
import type { FormModalProps } from '../utils/types';

export const useFormModal = ({
  request,
  onSubmit,
  sectionHeading,
}: Pick<FormModalProps, 'request' | 'onSubmit' | 'sectionHeading'>) => {
  const formId = useId();
  const sending = request.isPending || request.isSuccess;
  // Outra pessoa tirou o item: repetir o pedido não adianta.
  const gone = isGone(request.error);
  const submitButton = useRef<HTMLButtonElement>(null);

  // O botão principal fica desativado de vez: o foco passa para o de desistir, ao lado. Uma
  // resposta imediata pode chegar sem o `ModalFooter` ter visto o envio.
  useEffect(() => {
    if (!gone) return;
    submitButton.current?.parentElement
      ?.querySelector<HTMLElement>('button:not(:disabled)')
      ?.focus();
  }, [gone]);

  const focusOnClose = useCallback(
    (opener: HTMLElement | null) =>
      gone || !opener?.isConnected ? sectionHeading.current : opener,
    [gone, sectionHeading],
  );

  const submitForm = useCallback(
    (event: FormEvent) => {
      // Com o botão desativado, o Enter não deve repetir o pedido.
      if (gone) return event.preventDefault();
      onSubmit(event);
    },
    [gone, onSubmit],
  );

  return { formId, sending, gone, submitButton, focusOnClose, submitForm };
};
