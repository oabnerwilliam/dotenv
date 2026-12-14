// O que os itens do menu do usuário têm em comum.
import { DropdownMenu } from 'radix-ui';

/** Cursor, foco e destaque. O contorno de foco entra para dentro, senão o painel o corta. */
export const ITEM_STATE_CLASS =
  'cursor-pointer rounded-sm select-none focus-visible:-outline-offset-2 aria-disabled:cursor-not-allowed data-highlighted:bg-surface-hover-2';

export const ITEM_CLASS = `flex min-h-11 w-full items-center gap-2.5 px-2.5 text-sm font-medium text-fg-soft aria-disabled:text-fg-muted ${ITEM_STATE_CLASS}`;

export const ITEM_ICON = {
  'aria-hidden': true,
  size: 18,
  strokeWidth: 1.8,
  className: 'shrink-0 text-fg-muted',
} as const;

/** A dica à direita: por que o item está indisponível, ou o andamento dele. */
export const ASIDE_CLASS = 'ml-auto text-[12.5px] font-normal text-fg-muted';

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1.5 h-px bg-line" />;
}
