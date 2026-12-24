import { STATUS_LABEL, type EnvStatus } from '@env/shared';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

type StatusBadgeProps = Omit<ComponentProps<'button'>, 'children'> & {
  status: EnvStatus;
  /** Vira um botão, que abre a troca do uso (`UsageMenu`). Sem isto, só mostra. */
  interactive?: boolean;
  /** O `id` do texto, para o botão dizer o status atual como descrição. */
  textId?: string;
};

/** O status do ambiente por extenso. */
export function StatusBadge({
  status,
  interactive = false,
  textId,
  className,
  ...props
}: StatusBadgeProps) {
  const Box = (interactive ? 'button' : 'p') as 'button';
  return (
    <Box
      {...props}
      type={interactive ? 'button' : undefined}
      data-status={status}
      className={cn(
        'inline-flex min-h-11 items-center gap-2.5 rounded-sm border border-(--status)/60 bg-(--status)/16 px-4 text-sm font-semibold text-(--status)',
        interactive && 'cursor-pointer hover:bg-(--status)/26',
        className,
      )}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--status)" />
      <span id={textId}>
        <span className="sr-only">Status: </span>
        {STATUS_LABEL[status]}
      </span>
      {interactive && (
        <ChevronDown aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
      )}
    </Box>
  );
}
