import { STATUS_LABEL } from '@env/shared';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/cn';
import type { StatusBadgeProps } from '../utils/types';

/** O status do ambiente por extenso. */
export const StatusBadge = ({
  status,
  interactive = false,
  className,
  ...props
}: StatusBadgeProps) => {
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
      <span className="sr-only">Status: </span>
      {STATUS_LABEL[status]}
      {interactive && (
        <ChevronDown aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
      )}
    </Box>
  );
};
