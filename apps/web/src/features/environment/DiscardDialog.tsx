// "Descartar alterações?": o aviso que Esc, X e o clique no scrim abrem quando o formulário de
// edição tem algo não salvo. Fica por cima do drawer.
import { Dialog } from 'radix-ui';
import { useRef } from 'react';
import { EnvName } from '../../components/env/EnvName';
import { Button } from '../../components/ui/Button';
import { useReturnFocus } from '../../components/ui/useReturnFocus';

type DiscardDialogProps = {
  name: string;
  /** "Continuar editando", Esc ou o clique no scrim do aviso. */
  onContinue: () => void;
  onDiscard: () => void;
  /**
   * Para onde o foco vai ao continuar, se quem o tinha antes do aviso não está mais na tela (o
   * clique no scrim tira o foco do campo). `null` deixa o foco onde está.
   */
  fallbackFocus: () => HTMLElement | null;
  /** "Descartar" fecha o drawer, e é ele quem leva o foco ao card. */
  discarding: { current: boolean };
};

export function DiscardDialog({
  name,
  onContinue,
  onDiscard,
  fallbackFocus,
  discarding,
}: DiscardDialogProps) {
  const keep = useRef<HTMLButtonElement>(null);
  const returnFocus = useReturnFocus((opener) => {
    if (discarding.current) return null;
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
            O que você alterou em <EnvName name={name} size="inline" /> ainda não foi salvo e será
            perdido.
          </Dialog.Description>
          <div className="flex flex-wrap gap-2">
            <Button ref={keep} variant="accent" prompt className="flex-auto" onClick={onContinue}>
              Continuar editando
            </Button>
            <Button variant="orange" className="flex-auto" onClick={onDiscard}>
              Descartar
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
