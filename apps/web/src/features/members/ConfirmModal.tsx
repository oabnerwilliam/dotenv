// O que os três modais de confirmação da tela de membros têm em comum.
import { TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ModalFooter } from '../../components/ui/ModalFooter';
import { displayError } from '../../lib/mutations';
import { isGone } from './useMemberMutations';
import type { useModalClose } from './useModalClose';

/** O que cada modal repassa ao `mutate`. */
type RunOptions = { onSettled: () => void };

type ConfirmModalProps = {
  title: string;
  /** O corpo: a pergunta e o que acontece. */
  children: ReactNode;
  /** O botão principal. */
  action: {
    label: string;
    variant: 'accent' | 'orange';
    icon?: ReactNode;
    /** Envia o pedido. `onSettled` precisa rodar quando ele terminar: libera o botão. */
    run: (options: RunOptions) => void;
  };
  cancelLabel?: string;
  /** A situação do envio, como a mutação a informa. */
  request: { isPending: boolean; isSuccess: boolean; error: Error | null };
  sendingText: string;
  errorTitle: string;
  close: ReturnType<typeof useModalClose>;
  /** O título da seção de onde a ação saiu: recebe o foco se o botão de origem sumir. */
  sectionHeading: RefObject<HTMLHeadingElement | null>;
};

export function ConfirmModal({
  title,
  children,
  action,
  cancelLabel,
  request,
  sendingText,
  errorTitle,
  close,
  sectionHeading,
}: ConfirmModalProps) {
  const sending = request.isPending || request.isSuccess;
  const failure = request.error ? displayError(request.error) : null;
  const gone = isGone(request.error);
  const confirm = useRef<HTMLButtonElement>(null);
  // Uma referência, e não `request.isPending`: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);

  function run() {
    if (locked.current) return;
    locked.current = true;
    action.run({
      onSettled: () => {
        locked.current = false;
      },
    });
  }

  // O botão principal fica desativado de vez: o foco passa para o de desistir, ao lado. O
  // `ModalFooter` já faz isso no envio, mas uma resposta imediata pode chegar sem ele ser visto.
  useEffect(() => {
    if (!gone) return;
    confirm.current?.parentElement?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [gone]);

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title={title}
      focusOnClose={(opener) => {
        // A linha pode ainda estar na tela e sumir em seguida: por isso não basta olhar se o
        // botão de origem continua no documento.
        const lost = close.toHeading.current || gone || !opener?.isConnected;
        return lost ? sectionHeading.current : opener;
      }}
      footer={
        <ModalFooter
          onCancel={close.dismiss}
          cancelLabel={cancelLabel}
          status={sending ? sendingText : null}
        >
          <Button
            ref={confirm}
            variant={action.variant}
            prompt={action.variant === 'accent'}
            disabled={sending || gone}
            className="flex-auto"
            onClick={run}
          >
            {action.icon}
            {action.label}
          </Button>
        </ModalFooter>
      }
    >
      {children}
      {failure && (
        <Banner status="bloqueado" title={errorTitle}>
          {failure.message}
        </Banner>
      )}
    </Modal>
  );
}

/** A pergunta do modal. Os `strong` destacam o alvo. */
export function Question({ children }: { children: ReactNode }) {
  return (
    <p className="text-[15px] leading-relaxed wrap-anywhere text-fg-soft [&_strong]:text-fg">
      {children}
    </p>
  );
}

/** O que acontece depois de confirmar. */
export function Facts({ items }: { items: string[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-sm leading-normal wrap-anywhere text-fg-soft">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** Caixa laranja para o que a própria pessoa perde. */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div
      data-status="bloqueado"
      className="flex gap-2.5 rounded-md border border-(--status)/32 bg-(--status)/10 p-3"
    >
      <TriangleAlert
        aria-hidden="true"
        size={16}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-(--status)"
      />
      <p className="text-[13.5px] leading-normal text-fg">{children}</p>
    </div>
  );
}
