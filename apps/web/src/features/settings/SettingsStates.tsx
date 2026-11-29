// O que um painel das configurações mostra enquanto os dados não chegam, ou quando a consulta
// falha. Cada painel tem a própria consulta: um não espera o outro.
import type { RefObject } from 'react';
import { Banner } from '../../components/ui/Banner';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { useRescueFocus } from '../../lib/useRescueFocus';

type PanelStatesProps = {
  query: {
    data: unknown;
    isError: boolean;
    isFetching: boolean;
    failedToLoad: boolean;
    refetch: () => unknown;
  };
  /** Completa os textos: "os ambientes". */
  subject: `${'os' | 'as'} ${string}`;
  skeleton: 'rows' | 'rules';
  /** O título do painel: recebe o foco quando a faixa some com ele no botão. */
  heading: RefObject<HTMLHeadingElement | null>;
};

export function PanelStates({ query, subject, skeleton, heading }: PanelStatesProps) {
  const rescueRetry = useRescueFocus(() => heading.current);
  const loaded = query.data !== undefined;
  const retry = <RetryButton retrying={query.isFetching} onRetry={() => void query.refetch()} />;

  return (
    <>
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {loaded && query.isError && (
          <Banner
            status="bloqueado"
            title={`Não foi possível atualizar ${subject}`}
            actions={retry}
          >
            Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
          </Banner>
        )}
        {query.failedToLoad && (
          <Banner status="bloqueado" title={`Não foi possível carregar ${subject}`} actions={retry}>
            Confira sua conexão e tente de novo.
          </Banner>
        )}
      </div>
      {!loaded && !query.failedToLoad && (
        <div role="status" aria-busy="true">
          <span className="sr-only">Carregando {subject.slice(3)}</span>
          {skeleton === 'rows' ? <RowsSkeleton /> : <RulesSkeleton />}
        </div>
      )}
    </>
  );
}

const ROWS = [0, 1, 2];

function RowsSkeleton() {
  return (
    <div className="flex flex-col">
      {ROWS.map((row) => (
        <div
          key={row}
          className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-subtle py-3"
        >
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-[22px] w-14" />
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="ml-auto h-11 w-[88px]" />
        </div>
      ))}
    </div>
  );
}

function RulesSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-[260px] max-w-full" />
    </div>
  );
}
