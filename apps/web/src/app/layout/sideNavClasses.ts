// Classes do menu lateral, divididas entre o `SideNav` e o grupo Configurações.

/** Item de 44px, sem a cor do texto (quem usa escolhe: `ITEM_CLASS` ou a do grupo ativo). */
export const ITEM_BASE_CLASS =
  'flex h-11 w-full min-w-0 shrink-0 items-center gap-2 rounded-sm px-2.5 text-sm font-medium hover:bg-surface-hover aria-[current=page]:bg-surface-hover aria-[current=page]:text-accent';

export const ITEM_CLASS = `${ITEM_BASE_CLASS} text-fg-soft`;

/** Quadrado de 44px do menu recolhido. A borda e a cor de cada estado ficam por conta do uso. */
export const SQUARE_CLASS =
  'flex size-11 shrink-0 items-center justify-center rounded-sm border text-xs font-bold uppercase';

/** O quadrado de uma seção, parado. */
export const SQUARE_IDLE_CLASS = 'border-transparent text-fg-soft hover:bg-surface-hover';

export const iconProps = { 'aria-hidden': true, strokeWidth: 1.8, className: 'shrink-0' } as const;
