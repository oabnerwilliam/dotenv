import { CONNECTION_STATE_LABEL } from '@env/shared';
import { cn } from '../../../lib/cn';
import { STATE_DOT } from '../utils/constants';
import type { ConnectionStateProps } from '../utils/types';

/** O estado de uma conexão: o ponto colorido e o texto. A posição fica com quem usa. */
export const ConnectionState = ({ state, className }: ConnectionStateProps) => (
  <span
    className={cn('inline-flex shrink-0 items-center gap-1.5 text-[13px] text-fg-soft', className)}
  >
    <span aria-hidden="true" className={cn('size-2 rounded-full', STATE_DOT[state])} />
    {CONNECTION_STATE_LABEL[state]}
  </span>
);
