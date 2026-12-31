import { OBSERVATIONS_PER_SOURCE } from '@env/shared';
import { Banner } from '../../../components/ui/Banner';
import { Pagination } from '../../../components/ui/Pagination';
import { RetryButton } from '../../../components/ui/RetryButton';
import { cn } from '../../../lib/cn';
import { useNoticeList } from '../hooks/useNoticeList';
import type { NoticeListProps } from '../utils/types';
import { NoticeListSkeleton } from './NoticeListSkeleton';
import { ObservationRow } from './ObservationRow';

/**
 * Os deploys recentes, uma página por vez (`?avisos=`), com consulta própria: a falha da lista não
 * derruba o resto da página.
 */
export const NoticeList = ({ headingId, headingRef }: NoticeListProps) => {
  const {
    failedToLoad,
    stale,
    loading,
    fetching,
    busy,
    shown,
    range,
    page,
    pages,
    rescueRetry,
    retry,
    goToPage,
  } = useNoticeList({ headingRef });
  const retryButton = <RetryButton retrying={fetching} onRetry={retry} />;

  return (
    <div className="flex flex-col gap-3">
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {failedToLoad && (
          <Banner
            status="bloqueado"
            title="Não foi possível carregar os deploys recentes"
            actions={retryButton}
          >
            Confira sua conexão e tente de novo.
          </Banner>
        )}
        {stale && (
          <Banner
            status="bloqueado"
            title="Não foi possível atualizar os deploys recentes"
            actions={retryButton}
          >
            Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
          </Banner>
        )}
      </div>

      {loading && <NoticeListSkeleton />}

      {shown &&
        (shown.total === 0 ? (
          <p className="text-sm text-fg-muted">
            Nenhum deploy registrado ainda. Depois de configurar o pipeline, ou quando a leitura do
            código encontrar um deploy, ele aparece aqui.
          </p>
        ) : (
          <ul
            aria-labelledby={headingId}
            aria-busy={busy}
            className={cn('flex flex-col', busy && 'opacity-50')}
          >
            {shown.items.map((item) => (
              <ObservationRow key={item.id} item={item} />
            ))}
          </ul>
        ))}

      {/* Sempre no documento, para o leitor de tela anunciar a faixa nova. */}
      <p role="status" className="text-[13px] text-fg-muted empty:sr-only">
        {range}
      </p>

      <Pagination
        label="Paginação dos deploys recentes"
        page={page}
        pages={pages}
        busy={busy}
        onPage={goToPage}
      />

      <p className="text-[13px] text-fg-muted">
        Um deploy ligado a um ambiente e a um serviço cadastrados atualiza a branch e a data do
        serviço no board, se ninguém as digitou à mão. Guardamos os {OBSERVATIONS_PER_SOURCE} mais
        recentes de cada origem.
      </p>
    </div>
  );
};
