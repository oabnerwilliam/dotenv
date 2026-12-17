// "Descartar alterações?": o aviso de quem vai perder o que não salvou. Fica por cima de tudo
// (inclusive do modal do ambiente). Usado ao fechar o formulário de edição do ambiente e ao sair das Regras.
import { Dialog } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { useReturnFocus } from './useReturnFocus';

type DiscardDialogProps = {
  /** A frase que diz o que se perde. */
  children: ReactNode;
  /** "Continuar editando", Esc ou o clique no scrim do aviso. */
  onContinue: () => void;
  onDiscard: () => void;
  /**
   * Para onde o foco vai ao continuar, se quem o tinha antes do aviso não está mais na tela (o
   * clique no scrim tira o foco do campo). `null` deixa o foco onde está.
   */
  fallbackFocus: () => HTMLElement | null;
  /**
   * Ao descartar, quem decide o foco é quem usa o aviso: aqui ele não é devolvido. Sem isto, o
   * foco volta a quem o tinha, como ao continuar.
   */
  discarding?: { current: boolean };
  /** "Descartar" desativado (só por `aria-disabled`, sem perder o foco): um envio está a caminho. */
  discardDisabled?: boolean;
};

export function DiscardDialog({
  children,
  onContinue,
  onDiscard,
  fallbackFocus,
  discarding,
  discardDisabled = false,
}: DiscardDialogProps) {
  const keep = useRef<HTMLButtonElement>(null);
  const returnFocus = useReturnFocus((opener) => {
    if (discarding?.current) return null;
    return opener?.isConnected && opener !== document.body ? opener : fallbackFocus();
  });

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onContinue()}>
      <Dialog.Portal>
        <Dialog.Overlay data-scrim="" className="fixed inset-0 z-30 bg-scrim/72" />
        <Dialog.Content
          {...returnFocus}
          role="alertdialog"
          onOpenAutoFocus={(event) => {
            // Primeiro guarda quem tinha o foco, depois leva o foco ao botão seguro.
            returnFocus.onOpenAutoFocus();
            event.preventDefault();
            keep.current?.focus();
          }}
          className="fixed inset-x-4 top-24 z-30 mx-auto flex max-w-modal flex-col gap-[18px] rounded-lg border border-line-strong bg-surface p-5 shadow-[0_24px_64px_rgb(0_0_0/.6)]"
        >
          <Dialog.Title className="text-xl font-semibold wrap-anywhere">
            Descartar alterações?
          </Dialog.Title>
          <Dialog.Description className="text-[15px] leading-relaxed wrap-anywhere text-fg-soft">
            {children}
          </Dialog.Description>
          <div className="flex flex-wrap gap-2">
            <Button ref={keep} variant="accent" prompt className="flex-auto" onClick={onContinue}>
              Continuar editando
            </Button>
            <Button
              variant="orange"
              className="flex-auto"
              aria-disabled={discardDisabled}
              onClick={() => !discardDisabled && onDiscard()}
            >
              Descartar
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
