import type { EnvStatus } from '@env/shared';
import { X } from 'lucide-react';
import { domAnimation, LazyMotion, useIsPresent } from 'motion/react';
import * as m from 'motion/react-m';
import { Dialog } from 'radix-ui';
import type { ReactNode, RefObject } from 'react';
import { cn } from '../../lib/cn';
import { panelMotion, scrimMotion } from '../../lib/motion';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';
import { IconButton } from './IconButton';
import { keepOpenForPopup } from './popupEscape';
import { useReturnFocus } from './useReturnFocus';

type LargeModalProps = {
  open: boolean;
  /** `false`: já havia um modal no lugar, e este aparece sem animar a entrada. */
  enter?: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nome do diálogo para o leitor de tela. */
  label: string;
  /** Cor do topo e, por herança, das seções do corpo. */
  status?: EnvStatus;
  /** O que fica à esquerda, no topo. */
  header: ReactNode;
  /** Controles do topo, antes do "Fechar". */
  headerActions?: ReactNode;
  /** O corpo, que rola. As colunas são de quem usa. */
  children: ReactNode;
  footer?: ReactNode;
  /**
   * O rodapé continua montado, só para o leitor de tela: uma região viva precisa já existir
   * quando o texto dela muda.
   */
  footerHidden?: boolean;
  /**
   * O corpo é um formulário: sem o grupo focável dos detalhes, porque os campos já são
   * focáveis (e rolam o corpo quando recebem o foco).
   */
  form?: boolean;
  /** Troca o destino do foco no fechamento. Sem isto, ele volta para quem abriu. */
  focusOnClose?: (opener: HTMLElement | null) => HTMLElement | null;
  /** O botão "Fechar": recebe o foco na abertura, e serve de reserva a quem usa. */
  closeRef: RefObject<HTMLButtonElement | null>;
};

const BODY_CLASS = 'flex min-h-0 flex-1 flex-col overflow-y-auto *:shrink-0';

/**
 * Modal largo, em tela cheia abaixo de 768px: o topo e o rodapé ficam, o corpo rola.
 *
 * Entra animado. Para sair animado, quem usa o desmonta dentro de um `AnimatePresence`; só
 * mudar `open` fecha na hora.
 */
export function LargeModal({
  open,
  enter = true,
  onOpenChange,
  label,
  status,
  header,
  headerActions,
  children,
  footer,
  footerHidden = false,
  form = false,
  focusOnClose,
  closeRef,
}: LargeModalProps) {
  const returnFocus = useReturnFocus(focusOnClose);
  const still = usePrefersReducedMotion();
  const movement = <T extends object>(preset: T) =>
    still ? { initial: false } : enter ? preset : { ...preset, initial: false };
  // De saída, a caixa ainda está na tela mas nada nela responde. No estilo, e não numa classe,
  // porque o `pointer-events` do Radix é inline.
  const leaving = useIsPresent() ? undefined : ({ pointerEvents: 'none' } as const);

  return (
    <LazyMotion features={domAnimation} strict>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          {/* z-20: os modais de ação (z-30) abrem por cima deste. */}
          <Dialog.Overlay asChild style={leaving}>
            <m.div
              data-scrim=""
              className="fixed inset-0 z-20 bg-scrim/72"
              {...movement(scrimMotion)}
            />
          </Dialog.Overlay>
          <Dialog.Content
            asChild
            style={leaving}
            {...returnFocus}
            onOpenAutoFocus={(event) => {
              // Primeiro guarda quem abriu, depois move o foco. O "Fechar", e não o primeiro
              // controle do topo, para Enter logo ao abrir não disparar outra coisa.
              returnFocus.onOpenAutoFocus();
              event.preventDefault();
              closeRef.current?.focus();
            }}
            onEscapeKeyDown={keepOpenForPopup}
            // Sem texto de descrição: avisa o Radix para não procurar um.
            aria-describedby={undefined}
            data-status={status}
            // A partir de `md`, `inset` mais `m-auto` centraliza nos dois eixos, sem `transform`,
            // que é da animação. A altura é fixa: trocar o conteúdo não move o topo.
            className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-surface md:inset-x-6 md:m-auto md:h-[min(780px,calc(100dvh-5rem))] md:max-w-modal-lg md:rounded-lg md:border md:border-line-strong md:shadow-[0_24px_64px_rgb(0_0_0/.6)]"
          >
            <m.div {...movement(panelMotion)}>
              <Dialog.Title className="sr-only">{label}</Dialog.Title>
              <div
                className={cn(
                  // `flex-wrap`: em tela estreita, um aviso das ações desce para a linha de baixo.
                  'flex flex-wrap items-center gap-2 border-b border-line py-2.5 pr-4 pl-4 md:pl-7',
                  status && 'bg-linear-to-b from-(--status)/8 to-transparent',
                )}
              >
                <div className="min-w-0 flex-1">{header}</div>
                {headerActions}
                <Dialog.Close asChild>
                  <IconButton ref={closeRef} label="Fechar">
                    <X aria-hidden="true" size={18} strokeWidth={1.8} />
                  </IconButton>
                </Dialog.Close>
              </div>
              {form ? (
                <div className={BODY_CLASS}>{children}</div>
              ) : (
                // Focável para rolar pelo teclado, mesmo sem nenhum controle dentro. O anel de foco
                // fica para dentro, senão a borda do modal o corta.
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
                <div
                  className={
                    footerHidden
                      ? 'sr-only'
                      : 'flex flex-wrap gap-2 border-t border-line bg-bg px-5 py-4'
                  }
                >
                  {footer}
                </div>
              )}
            </m.div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </LazyMotion>
  );
}
