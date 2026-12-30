// O que os modais de criar e editar das configurações têm em comum.
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { ModalFailure } from '../../../components/ui/ModalFailure';
import { ModalFooter } from '../../../components/ui/ModalFooter';
import { useFormModal } from '../hooks/useFormModal';
import type { FormModalProps } from '../utils/types';

export const FormModal = ({
  title,
  actionLabel,
  actionVariant = 'accent',
  sendingText,
  errorTitle,
  request,
  failure,
  onSubmit,
  onOpenFocus,
  close,
  sectionHeading,
  conflict,
  children,
}: FormModalProps) => {
  const { formId, sending, gone, submitButton, focusOnClose, submitForm } = useFormModal({
    request,
    onSubmit,
    sectionHeading,
  });

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title={title}
      focusOnOpen={onOpenFocus}
      focusOnClose={focusOnClose}
      footer={
        <ModalFooter onCancel={close.dismiss} status={sending ? sendingText : null}>
          {/* Fica fora do `<form>`, no rodapé: o atributo `form` liga um ao outro. */}
          <Button
            ref={submitButton}
            type="submit"
            form={formId}
            variant={actionVariant}
            prompt
            disabled={sending || gone}
            className="flex-auto"
          >
            {actionLabel}
          </Button>
        </ModalFooter>
      }
    >
      {conflict}
      {/* `noValidate`: quem valida é o schema, com as mensagens em português. */}
      <form id={formId} noValidate onSubmit={submitForm} className="flex flex-col gap-[18px]">
        {children}
      </form>
      {failure && <ModalFailure title={errorTitle}>{failure}</ModalFailure>}
    </Modal>
  );
};
