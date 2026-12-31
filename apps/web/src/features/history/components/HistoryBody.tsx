import { History } from 'lucide-react';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { RetryButton } from '../../../components/ui/RetryButton';
import { groupByDay } from '../utils/functions';
import type { HistoryBodyProps } from '../utils/types';
import { HistoryLoading } from './HistoryLoading';
import { HistoryRow } from './HistoryRow';

/** O que vem abaixo dos filtros: a lista, o carregando, o vazio ou a falha. */
export const HistoryBody = ({ history, filtered, slug, onClear }: HistoryBodyProps) => {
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
        Nada corresponde aos filtros escolhidos neste período. Tente outro período ou limpe os
        filtros.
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
        data-fall=""
        data-fall-group=""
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
};
