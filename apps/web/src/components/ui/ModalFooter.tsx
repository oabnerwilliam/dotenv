import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';

type ModalFooterProps = {
  /** O botão principal, que fica desativado durante o envio. */
  children: ReactNode;
  onCancel: () => void;
  /** Linha de situação do envio; `null` quando não há envio. */
  status: string | null;
  /** Rótulo do botão de desistir, quando "Cancelar" confundiria (cancelar um convite). */
  cancelLabel?: string;
};

export function ModalFooter({
  children,
  onCancel,
  status,
  cancelLabel = 'Cancelar',
}: ModalFooterProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  const sending = status !== null;

  // Ao desativar o botão focado, o navegador joga o foco no `body`, fora do modal: o Tab deixa
  // de partir de dentro dele. O foco passa para o botão de desistir, ao lado.
  useEffect(() => {
    if (!sending) return;
    const active = document.activeElement;
    if (active === document.body || active?.matches(':disabled')) cancel.current?.focus();
  }, [sending]);

  return (
    <>
      {children}
      <Button ref={cancel} variant="ghost" onClick={onCancel}>
        {cancelLabel}
      </Button>
      {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
      <p role="status" className="w-full text-[13.5px] text-fg-muted empty:-mt-2">
        {status}
      </p>
    </>
  );
}
