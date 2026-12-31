import { cn } from '../../../lib/cn';
import { requestsLabel } from '../utils/functions';
import type { RequestBadgeProps } from '../utils/types';

/**
 * O selo com quantos pedidos de entrada esperam um admin. O número é só para quem vê; o texto
 * por extenso é para o leitor de tela. Sem pedidos, não desenha nada.
 */
export const RequestBadge = ({ count, className }: RequestBadgeProps) => {
  if (count <= 0) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-accent bg-accent/16 px-1.5 font-mono text-[11px] font-bold text-accent',
          className,
        )}
      >
        {count > 99 ? '99+' : count}
      </span>
      <span className="sr-only">{requestsLabel(count)}</span>
    </>
  );
};
