import { ArrowRight, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClass } from '../../../components/ui/buttonClass';
import { Panel } from '../../../components/ui/Panel';
import { RetryButton } from '../../../components/ui/RetryButton';
import { Skeleton } from '../../../components/ui/Skeleton';
import type { SummaryPanelProps } from '../utils/types';

/**
 * O painel com um resumo e o atalho para a página. Cada um cuida do próprio carregando e da
 * própria falha, e o atalho funciona em qualquer estado.
 */
export const SummaryPanel = <T,>({
  title,
  loadingText,
  query,
  link,
  children,
}: SummaryPanelProps<T>) => {
  const { data, failedToLoad } = query;

  return (
    <Panel title={title}>
      {(headingId) => (
        <>
          {data !== undefined && children(data, headingId)}
          {data === undefined && !failedToLoad && (
            <div role="status" aria-busy="true" className="flex flex-col gap-2.5">
              <span className="sr-only">{loadingText}</span>
              <Skeleton className="h-3.5 w-[45%]" />
              <Skeleton className="h-3 w-[35%]" />
            </div>
          )}
          {data === undefined && failedToLoad && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] text-fg-soft">
              <TriangleAlert
                aria-hidden="true"
                size={16}
                strokeWidth={1.8}
                className="shrink-0 text-bloqueado"
              />
              <span>Não foi possível carregar o resumo.</span>
              <RetryButton retrying={query.isFetching} onRetry={() => void query.refetch()} />
            </div>
          )}
          <Link
            to={link.to}
            className={buttonClass({ variant: 'ghost', size: 'sm', className: 'self-start' })}
          >
            {link.label}
            <ArrowRight aria-hidden="true" size={16} strokeWidth={1.8} />
          </Link>
        </>
      )}
    </Panel>
  );
};
