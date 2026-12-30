import type { ComponentProps } from 'react';

/** As colunas rolam dentro desta caixa; a página não rola na horizontal. */
export const BoardColumns = (props: ComponentProps<'div'>) => (
  <div {...props} className="flex min-w-0 gap-4 overflow-x-auto pb-2" />
);
