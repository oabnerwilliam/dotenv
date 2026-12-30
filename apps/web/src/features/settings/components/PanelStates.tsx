// O que um painel das configurações mostra enquanto os dados não chegam, ou quando a consulta
// falha. Cada painel tem a própria consulta: um não espera o outro.
import { Banner } from '../../../components/ui/Banner';
import { RetryButton } from '../../../components/ui/RetryButton';
import { usePanelStates } from '../hooks/usePanelStates';
import type { PanelStatesProps } from '../utils/types';
import { RowsSkeleton } from './RowsSkeleton';
import { RulesSkeleton } from './RulesSkeleton';

export const PanelStates = ({ query, subject, skeleton, heading }: PanelStatesProps) => {
  const { rescueRetry, loaded, retry } = usePanelStates({ query, heading });
  const retryButton = <RetryButton retrying={query.isFetching} onRetry={retry} />;

  return (
    <>
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {loaded && query.isError && (
          <Banner
            status="bloqueado"
            title={`Não foi possível atualizar ${subject}`}
            actions={retryButton}
          >
            Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
          </Banner>
        )}
        {query.failedToLoad && (
          <Banner
            status="bloqueado"
            title={`Não foi possível carregar ${subject}`}
            actions={retryButton}
          >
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
};
