import { History } from 'lucide-react';
import { useQueryStates } from 'nuqs';
import { useRef } from 'react';
import { PageHeader } from '../../app/layout/PageHeader';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { historyParsers } from '../../lib/urlState';
import { useProject } from '../projects/ProjectScope';
import { groupByDay } from './groupByDay';
import { HistoryFilters } from './HistoryFilters';
import { HistoryRow, ROW_GRID } from './HistoryRow';
import { PERIODO_LABEL } from './periodo';
import { useHistory } from './useHistory';

/** O histórico do projeto, em `/p/:projeto/historico`. */
export function HistoryPage() {
  const { slug } = useProject();
  const [filters, setFilters] = useQueryStates(historyParsers);
  const history = useHistory(filters);
  const heading = useRef<HTMLHeadingElement>(null);
  const filtered = filters.ambiente !== null || filters.tipo !== null;

  return (
    <div className="flex w-full max-w-[1100px] min-w-0 flex-col gap-5">
      <PageHeader path={`~/projetos/${slug}/historico`} title="Histórico" headingRef={heading} />
      <HistoryFilters {...filters} onChange={(changes) => void setFilters(changes)} />
      <Body
        history={history}
        filtered={filtered}
        period={PERIODO_LABEL[filters.periodo]}
        slug={slug}
        onClear={() => void setFilters({ ambiente: null, tipo: null })}
      />
    </div>
  );
}

type BodyProps = {
  history: ReturnType<typeof useHistory>;
  filtered: boolean;
  period: string;
  slug: string;
  onClear: () => void;
};

function Body({ history, filtered, period, slug, onClear }: BodyProps) {
  const { events, isPending, failedToLoad, isFetching } = history;

  if (failedToLoad) {
    return (
      <Banner
        status="bloqueado"
        title="Não foi possível carregar o histórico"
        actions={<RetryButton retrying={isFetching} onRetry={() => void history.refetch()} />}
      >
        Confira sua conexão e tente de novo.
      </Banner>
    );
  }
  if (isPending) return <HistoryLoading />;

  if (events.length === 0) {
    return filtered ? (
      <EmptyState
        icon={History}
        title="Nenhum evento com esses filtros"
        actions={
          <Button variant="ghost" onClick={onClear}>
            Limpar filtros
          </Button>
        }
      >
        Não houve eventos com o ambiente e o tipo escolhidos em {period.toLowerCase()}. Tente outro
        período ou limpe os filtros.
      </EmptyState>
    ) : (
      <EmptyState command={`env log --project=${slug}`} title="Nenhum evento no período">
        Reservas, liberações, bloqueios e edições dos ambientes aparecem aqui. Tente um período
        maior.
      </EmptyState>
    );
  }

  const groups = groupByDay(events, new Date());

  return (
    <>
      {/* Em largura estreita rola só a tabela: a caixa vira uma região rolável com teclado. */}
      <div
        role="region"
        aria-label="Eventos"
        // Quem usa só o teclado rola a tabela por aqui.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-line bg-bg pb-2"
      >
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h2 className="min-w-[700px] px-4 pt-4 pb-2 text-[13px] font-semibold text-fg-muted">
              {group.label}
            </h2>
            <ul>
              {group.items.map((event) => (
                <HistoryRow key={event.id} event={event} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {history.isFetchNextPageError && (
        <Banner
          status="bloqueado"
          title="Não foi possível carregar mais eventos"
          actions={
            <RetryButton
              retrying={history.isFetchingNextPage}
              onRetry={() => void history.fetchNextPage()}
            />
          }
        >
          Os eventos acima continuam na tela. Confira sua conexão e tente de novo.
        </Banner>
      )}
      {history.hasNextPage && !history.isFetchNextPageError && (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            aria-disabled={history.isFetchingNextPage}
            onClick={() => {
              if (!history.isFetchingNextPage) void history.fetchNextPage();
            }}
          >
            {history.isFetchingNextPage ? 'Carregando…' : 'Carregar mais'}
          </Button>
        </div>
      )}
    </>
  );
}

function HistoryLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="overflow-hidden rounded-lg border border-line bg-bg pb-2"
    >
      <span className="sr-only">Carregando o histórico</span>
      <div className="px-4 pt-4 pb-2">
        <Skeleton className="h-4 w-40" />
      </div>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className={`${ROW_GRID} min-h-[52px] items-center border-t border-line-subtle`}
        >
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-5 w-14 justify-self-end" />
        </div>
      ))}
    </div>
  );
}
