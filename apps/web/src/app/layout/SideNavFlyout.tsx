// O painel flutuante do menu recolhido: um quadrado que abre, ao lado, a lista de páginas de um
// grupo (Configurações, Equipe).
import { DropdownMenu } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { cn } from '../../lib/cn';
import { focusTitleOn } from '../../lib/titleFocus';
import { RequestBadge } from '../../features/join/components/RequestBadge';
import { ITEM_STATE_CLASS } from './menuItem';

type SideNavFlyoutProps = {
  /** O nome do quadrado e do painel, e o rótulo visível no alto do painel. */
  label: string;
  /** `badge`: quantos itens esperam (pedidos de entrada); zero ou ausente, sem selo. */
  items: readonly { to: string; label: string; badge?: number }[];
  /** `start`: o painel desce a partir do topo do quadrado; `end`: sobe a partir da base. */
  align: 'start' | 'end';
  triggerClassName: string;
  /** O conteúdo do quadrado já traz o nome (texto só para leitor de tela): sem `aria-label`. */
  namedByContent?: boolean;
  children: ReactNode;
};

/**
 * Escolher uma página leva o foco ao título dela (o painel some); Esc, clique fora ou escolher a
 * que já está aberta devolvem o foco ao quadrado.
 */
export function SideNavFlyout({
  label,
  items,
  align,
  triggerClassName,
  namedByContent = false,
  children,
}: SideNavFlyoutProps) {
  const { pathname } = useLocation();
  // A página escolhida: o Radix não devolve o foco ao quadrado, que a página nova o leva ao título.
  const chosen = useRef(false);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={namedByContent ? undefined : label}
        title={label}
        className={triggerClassName}
      >
        {children}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="right"
          align={align}
          sideOffset={8}
          collisionPadding={16}
          aria-label={label}
          // Sem isto o Radix usaria o nome do botão como nome do menu.
          aria-labelledby={undefined}
          onCloseAutoFocus={(event) => {
            if (chosen.current) event.preventDefault();
            chosen.current = false;
          }}
          className="z-40 max-h-(--radix-dropdown-menu-content-available-height) w-60 max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]"
        >
          {/* O nome do menu já é lido; o rótulo é só para quem vê. */}
          <DropdownMenu.Label
            aria-hidden="true"
            className="truncate px-2.5 pt-2 pb-1.5 text-xs font-semibold text-fg-muted"
          >
            {label}
          </DropdownMenu.Label>
          {items.map(({ to, label: itemLabel, badge = 0 }) => {
            const here = pathname === to;
            return (
              <DropdownMenu.Item
                key={to}
                asChild
                // No clique, e não no `onSelect` (o Radix não repassa o evento): com uma tecla
                // modificadora o endereço abre em outra aba, e esta fica como está. O Enter do
                // teclado também chega aqui como clique.
                onClick={(event) => {
                  if (here || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                    return;
                  }
                  chosen.current = true;
                  focusTitleOn(to);
                }}
                className={cn(
                  'flex min-h-11 w-full items-center px-2.5 text-sm font-medium',
                  ITEM_STATE_CLASS,
                  here ? 'bg-surface-hover text-accent' : 'text-fg-soft',
                )}
              >
                <Link to={to} aria-current={here ? 'page' : undefined}>
                  {itemLabel}
                  <RequestBadge count={badge} className="ml-auto" />
                </Link>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
