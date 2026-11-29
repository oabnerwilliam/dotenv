// As quatro colunas do board e a caixa que as faz rolar na horizontal.
import type { EnvStatus } from '@env/shared';
import { Plus } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const TITLES: Record<EnvStatus, string> = {
  livre: 'Livres',
  reservado: 'Reservados',
  uso: 'Em uso',
  bloqueado: 'Bloqueados',
};

/** As colunas rolam dentro desta caixa; a página não rola na horizontal. */
export function BoardColumns(props: ComponentProps<'div'>) {
  return <div {...props} className="flex min-w-0 gap-4 overflow-x-auto pb-2" />;
}

/** Rola a caixa das colunas até a do status, sem mover o foco nem a página. */
export function revealColumn(box: HTMLElement, status: EnvStatus) {
  const column = box.querySelector(`section[data-status="${status}"]`);
  if (!column) return;
  const visible = box.getBoundingClientRect();
  const target = column.getBoundingClientRect();
  // Quanto falta de cada lado. Numa coluna mais larga que a caixa, vale o começo dela.
  if (target.left < visible.left) box.scrollLeft += target.left - visible.left;
  else if (target.right > visible.right) {
    box.scrollLeft += Math.min(target.right - visible.right, target.left - visible.left);
  }
}

type EnvColumnProps = {
  status: EnvStatus;
  /** Quantos ambientes há nela; sem ele (carregando), um travessão. */
  count?: number;
  /** Com um token pressionado: `on` é a coluna escolhida e `off`, as outras. */
  highlight?: 'on' | 'off';
  /** Sem isto, a coluna não tem o botão "Novo". */
  onNew?: () => void;
  children: ReactNode;
};

export function EnvColumn({ status, count, highlight, onNew, children }: EnvColumnProps) {
  const headingId = useId();
  const title = TITLES[status];

  return (
    <section
      data-status={status}
      aria-labelledby={headingId}
      className={cn(
        // `relative`: sem ele, os textos `sr-only` escapam da caixa de rolagem e a página
        // passa a rolar na horizontal.
        'env-column relative flex min-h-[600px] min-w-[260px] flex-1 basis-[260px] flex-col gap-3 p-3 transition-[opacity,border-color] duration-200',
        highlight === 'on' &&
          'border-solid border-(--status) shadow-[inset_0_0_0_1px_var(--status)]',
        // 88% é o limite do contraste 4.5:1 nos textos esmaecidos: não reduzir.
        highlight === 'off' && 'border-line-subtle opacity-88',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-(--status) px-1 pt-1 font-mono text-[13px] text-(--status)',
          highlight === 'on' ? 'border-b-2 pb-[9px]' : 'border-b border-(--status)/50 pb-2.5',
        )}
      >
        <h2 id={headingId} className="font-bold lowercase">
          <span aria-hidden="true">[</span>
          {title}
          <span aria-hidden="true">]</span>
        </h2>
        <span className="font-semibold">
          <span aria-hidden="true">{count ?? '–'}</span>
          {count !== undefined && (
            <span className="sr-only">
              {count} {count === 1 ? 'ambiente' : 'ambientes'}
            </span>
          )}
        </span>
      </div>
      {children}
      {onNew && (
        <button
          type="button"
          aria-label={`Novo ambiente (coluna ${title})`}
          onClick={onNew}
          className="inline-flex h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-dashed border-(--status)/32 text-sm font-semibold text-fg-muted hover:border-(--status) hover:text-(--status)"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
          Novo
        </button>
      )}
    </section>
  );
}
