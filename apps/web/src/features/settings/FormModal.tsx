// O que os modais de criar e editar das configurações têm em comum.
import { useEffect, useId, useRef, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ModalFailure } from '../../components/ui/ModalFailure';
import { ModalFooter } from '../../components/ui/ModalFooter';
import type { useModalClose } from '../../components/ui/useModalClose';
import { ApiError } from '../../lib/api';
import { applyApiErrors } from '../../lib/forms';
import { displayError, isGone, isVersionConflict } from '../../lib/mutations';

type Save<T> = {
  mutate: (input: T, options: { onError: (error: Error) => void }) => void;
};

/**
 * O envio do formulário: um pedido por vez, os erros da API nos campos e o foco no primeiro
 * deles. `fields` são os campos na ordem da tela. `onConflict` roda quando outra pessoa gravou
 * antes (versão velha): o aviso é da tela, e o que foi digitado fica.
 */
export function useModalSubmit<Values extends FieldValues, Input>(
  form: UseFormReturn<Values, unknown, Input>,
  save: Save<Input>,
  fields: Path<Values>[],
  onConflict?: () => void,
) {
  // Uma referência, e não a situação da mutação: vale já no segundo envio, antes de a tela
  // mudar. Só a falha libera: no sucesso o modal fecha.
  const locked = useRef(false);

  return (event: FormEvent) => {
    void form.handleSubmit((input) => {
      if (locked.current) return;
      locked.current = true;
      save.mutate(input, {
        onError: (error) => {
          locked.current = false;
          if (onConflict && isVersionConflict(error)) {
            form.clearErrors('root');
            return onConflict();
          }
          applyApiErrors(displayError(error), form.setError);
          const refused = error instanceof ApiError ? error.fields : undefined;
          const first = fields.find((name) => refused?.[name]);
          if (first) form.setFocus(first);
        },
      });
    })(event);
  };
}

type FormModalProps = {
  title: ReactNode;
  actionLabel: string;
  /** A cor do botão principal; `orange` é a das ações que travam o ambiente. */
  actionVariant?: 'accent' | 'orange';
  sendingText: string;
  errorTitle: string;
  /** A situação do envio, como a mutação a informa. */
  request: { isPending: boolean; isSuccess: boolean; error: Error | null };
  /** O erro que não é de um campo. */
  failure: string | undefined;
  onSubmit: (event: FormEvent) => void;
  onOpenFocus: () => void;
  close: ReturnType<typeof useModalClose>;
  /** O título do painel: recebe o foco se o botão que abriu o modal sumir. */
  sectionHeading: RefObject<HTMLElement | null>;
  /** A faixa "outra pessoa alterou", acima dos campos. */
  conflict?: ReactNode;
  /** Os campos. */
  children: ReactNode;
};

export function FormModal({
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
}: FormModalProps) {
  const formId = useId();
  const sending = request.isPending || request.isSuccess;
  // Outra pessoa tirou o item: repetir o pedido não adianta.
  const gone = isGone(request.error);
  const submit = useRef<HTMLButtonElement>(null);

  // O botão principal fica desativado de vez: o foco passa para o de desistir, ao lado. Uma
  // resposta imediata pode chegar sem o `ModalFooter` ter visto o envio.
  useEffect(() => {
    if (!gone) return;
    submit.current?.parentElement?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [gone]);

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title={title}
      focusOnOpen={onOpenFocus}
      focusOnClose={(opener) => (gone || !opener?.isConnected ? sectionHeading.current : opener)}
      footer={
        <ModalFooter onCancel={close.dismiss} status={sending ? sendingText : null}>
          {/* Fica fora do `<form>`, no rodapé: o atributo `form` liga um ao outro. */}
          <Button
            ref={submit}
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
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          // Com o botão desativado, o Enter não deve repetir o pedido.
          if (gone) return event.preventDefault();
          onSubmit(event);
        }}
        className="flex flex-col gap-[18px]"
      >
        {children}
      </form>
      {failure && (
        <ModalFailure title={errorTitle}>
          {failure}
        </ModalFailure>
      )}
    </Modal>
  );
}
