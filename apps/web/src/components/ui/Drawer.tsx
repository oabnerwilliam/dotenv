import type { EnvStatus } from '@env/shared';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode, Ref } from 'react';
import { cn } from '../../lib/cn';
import { IconButton } from './IconButton';
import { keepOpenForPopup } from './popupEscape';
import { useReturnFocus } from './useReturnFocus';

type DrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nome do painel para o leitor de tela. */
  label: string;
  /** Cor do cabeçalho e, por herança, das seções do corpo. */
  status?: EnvStatus;
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * O corpo é um formulário: sem o grupo focável dos detalhes, porque os campos já são
   * focáveis (e rolam o corpo quando recebem o foco).
   */
  form?: boolean;
  /** Troca o destino do foco no fechamento. Sem isto, ele volta para quem abriu. */
  focusOnClose?: (opener: HTMLElement | null) => HTMLElement | null;
  /** O botão "Fechar painel", para levar o foco a ele quando o focado deixa de existir. */
  closeRef?: Ref<HTMLButtonElement>;
};

const BODY_CLASS = 'flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-5 py-6 *:shrink-0';

export function Drawer({
  open,
  onOpenChange,
  label,
  status,
  header,
  children,
  footer,
  form = false,
  focusOnClose,
  closeRef,
}: DrawerProps) {
  const returnFocus = useReturnFocus(focusOnClose);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* z-20: um modal aberto por cima do drawer (z-30) fica na frente. */}
        <Dialog.Overlay data-scrim="" className="fixed inset-0 z-20 bg-scrim/62" />
        <Dialog.Content
          {...returnFocus}
          onEscapeKeyDown={keepOpenForPopup}
          aria-describedby={undefined}
          data-status={status}
          className="fixed inset-y-0 right-0 z-20 flex w-full max-w-drawer flex-col border-l border-line-strong bg-surface-2 shadow-[-24px_0_64px_rgb(0_0_0/.5)]"
        >
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <div
            className={cn(
              'flex items-start gap-2.5 border-b border-line px-5 pt-5 pb-4',
              status && 'bg-linear-to-b from-(--status)/8 to-transparent',
            )}
          >
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5">{header}</div>
            <Dialog.Close asChild>
              <IconButton ref={closeRef} label="Fechar painel">
                <X aria-hidden="true" size={18} strokeWidth={1.8} />
              </IconButton>
            </Dialog.Close>
          </div>
          {form ? (
            <div className={BODY_CLASS}>{children}</div>
          ) : (
            // Focável para rolar pelo teclado, mesmo sem nenhum controle dentro. O anel de foco
            // fica para dentro, senão a borda da tela o corta.
            <div
              role="group"
              aria-label="Detalhes do ambiente"
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              className={cn(BODY_CLASS, 'focus-visible:-outline-offset-2')}
            >
              {children}
            </div>
          )}
          {footer && (
            <div className="flex flex-wrap gap-2 border-t border-line bg-bg px-5 py-4">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
