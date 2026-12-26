import { pageWindow } from '@env/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { buttonClass } from './buttonClass';

type PaginationProps = {
  /** Nomeia a navegação para quem usa leitor de tela. */
  label: string;
  page: number;
  pages: number;
  /** A página pedida ainda não chegou: nada responde, sem tirar o foco do botão. */
  busy?: boolean;
  onPage: (page: number) => void;
};

// Na forma curta (painel estreito) ficam a primeira, a atual e a última. É o contêiner que decide,
// e não a janela: o menu lateral aberto estreita o painel. `@max-xl:` vence o `inline-flex` do botão.
const BUTTON = { size: 'row', className: 'min-w-11' } as const;

/** "Anterior", os números e "Próxima". Com uma página só, não aparece. */
export function Pagination({ label, page, pages, busy = false, onPage }: PaginationProps) {
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const current = useRef<HTMLButtonElement>(null);

  // Chegando numa ponta, o botão usado fica desativado: o foco passa ao número da página.
  useEffect(() => {
    const focused = document.activeElement;
    if (
      (page === 1 && focused === previous.current) ||
      (page === pages && focused === next.current)
    )
      current.current?.focus();
  }, [page, pages]);

  if (pages <= 1) return null;

  function go(target: number) {
    if (!busy && target !== page && target >= 1 && target <= pages) onPage(target);
  }

  return (
    <nav aria-label={label} className="@container flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-center gap-1.5 @xl:justify-start">
        <button
          ref={previous}
          type="button"
          aria-disabled={busy || page <= 1}
          onClick={() => go(page - 1)}
          className={buttonClass({ variant: 'ghost', ...BUTTON })}
        >
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.8} />
          <span className="@max-xl:sr-only">Anterior</span>
        </button>

        {pageWindow(page, pages).map((item, index) =>
          item === 'gap' ? (
            <span
              key={`gap-${index}`}
              aria-hidden="true"
              className="min-w-6 text-center text-fg-muted @max-xl:hidden"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              ref={item === page ? current : undefined}
              type="button"
              aria-label={`Página ${item}`}
              aria-current={item === page ? 'page' : undefined}
              aria-disabled={busy}
              onClick={() => go(item)}
              className={cn(
                buttonClass({ variant: item === page ? 'current' : 'ghost', ...BUTTON }),
                item !== page && item !== 1 && item !== pages && '@max-xl:hidden',
              )}
            >
              {/* Num filho: no botão, o `font-sans` dele venceria. */}
              <span className="font-mono">{item}</span>
            </button>
          ),
        )}

        <button
          ref={next}
          type="button"
          aria-disabled={busy || page >= pages}
          onClick={() => go(page + 1)}
          className={buttonClass({ variant: 'ghost', ...BUTTON })}
        >
          <span className="@max-xl:sr-only">Próxima</span>
          <ChevronRight aria-hidden="true" size={16} strokeWidth={1.8} />
        </button>
      </div>
      <p className="text-center text-[13px] text-fg-muted @xl:hidden">
        Página {page} de {pages}
      </p>
    </nav>
  );
}
