// Uma das quatro colunas do board.
import { ENVIRONMENT_LIMIT } from '@env/shared';
import { Plus } from 'lucide-react';
import { useId } from 'react';
import { cn } from '../../../lib/cn';
import { COLUMN_TITLES } from '../utils/constants';
import type { EnvColumnProps } from '../utils/types';

export const EnvColumn = ({
  status,
  count,
  highlight,
  onNew,
  newBlockedBy,
  children,
}: EnvColumnProps) => {
  const headingId = useId();
  const title = COLUMN_TITLES[status];

  return (
    <section
      data-status={status}
      data-fall=""
      data-fall-group=""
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
      {/* No limite, desativado só por `aria-disabled`: o mesmo botão, que continua focável. */}
      {onNew && (
        <button
          type="button"
          // No limite o texto visível muda, e o nome começa por ele: quem comanda por voz fala o
          // que lê (WCAG 2.5.3, conferida pelo axe).
          aria-label={
            newBlockedBy
              ? `Novo · limite de ${ENVIRONMENT_LIMIT} ambientes (coluna ${title})`
              : `Novo ambiente (coluna ${title})`
          }
          aria-disabled={newBlockedBy ? true : undefined}
          aria-describedby={newBlockedBy}
          onClick={() => {
            if (!newBlockedBy) onNew();
          }}
          className={cn(
            'inline-flex h-12 w-full shrink-0 items-center justify-center gap-1.5 rounded-sm border border-dashed text-sm font-semibold text-fg-muted',
            newBlockedBy
              ? 'cursor-not-allowed border-line'
              : 'cursor-pointer border-(--status)/32 hover:border-(--status) hover:text-(--status)',
          )}
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
          <span>
            Novo
            {newBlockedBy && (
              <span className="text-[12.5px] font-normal"> · limite de {ENVIRONMENT_LIMIT}</span>
            )}
          </span>
        </button>
      )}
    </section>
  );
};
