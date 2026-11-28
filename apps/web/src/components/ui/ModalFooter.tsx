import type { ReactNode } from 'react';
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
  return (
    <>
      {children}
      <Button variant="ghost" onClick={onCancel}>
        {cancelLabel}
      </Button>
      {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
      <p role="status" className="w-full text-[13.5px] text-fg-muted empty:-mt-2">
        {status}
      </p>
    </>
  );
}
