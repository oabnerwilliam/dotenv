import { OBSERVATIONS_PER_SOURCE, type DeployObservation, type ObservationPage } from '@env/shared';
import { useQueryState } from 'nuqs';
import { useEffect, useRef, useState } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Pagination } from '../../components/ui/Pagination';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { Tag } from '../../components/ui/Tag';
import { cn } from '../../lib/cn';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { avisosParser } from '../../lib/urlState';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { useDeployObservations } from './usePipelineNotice';

/**
 * Os deploys recentes, uma página por vez (`?avisos=`), com consulta própria: a falha da lista não
 * derruba o resto do painel.
 */
export function NoticeList({ headingId }: { headingId: string }) {
  const [page, setPage] = useQueryState('avisos', avisosParser);
  const query = useDeployObservations(page);
  const { data, failedToLoad, isError, isFetching, isPlaceholderData } = query;
  const heading = useRef<HTMLHeadingElement>(null);
  const rescueRetry = useRescueFocus(() => heading.current);

  // O total de páginas continua valendo quando uma falha, para a pessoa poder voltar.
  const [knownPages, setKnownPages] = useState(0);
  if (data && data.pages !== knownPages) setKnownPages(data.pages);
  const pages = data?.pages ?? knownPages;

  // Pedida além do fim, a API devolve a última: a URL passa a dizer a que está na tela. Só com
  // uma resposta que acabou de dar certo, e não com o que sobrou de antes.
  const settled = data && !isPlaceholderData && !isFetching && !isError;
  const redirect = settled && data.page !== page ? data : null;
  const { adopt } = query;
  useEffect(() => {
    if (!redirect) return;
    adopt(redirect);
    void setPage(redirect.page);
  }, [redirect, adopt, setPage]);

  const busy = isPlaceholderData && !failedToLoad;
  const shown = failedToLoad ? undefined : data;
  const retry = <RetryButton retrying={isFetching} onRetry={() => void query.refetch()} />;

  return (
    <div className="flex flex-col gap-3">
      <h3
        ref={heading}
        id={headingId}
        tabIndex={-1}
        className="text-sm font-semibold text-fg-soft outline-offset-2"
      >
        Deploys recentes
      </h3>

      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {failedToLoad && (
          <Banner
            status="bloqueado"
            title="Não foi possível carregar os deploys recentes"
            actions={retry}
          >
            Confira sua conexão e tente de novo.
          </Banner>
        )}
        {shown && isError && (
          <Banner
            status="bloqueado"
            title="Não foi possível atualizar os deploys recentes"
            actions={retry}
          >
            Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
          </Banner>
        )}
      </div>

      {!data && !failedToLoad && <ListSkeleton />}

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
              <Observation key={item.id} item={item} />
            ))}
          </ul>
        ))}

      {/* Sempre no documento, para o leitor de tela anunciar a faixa nova. */}
      <p role="status" className="text-[13px] text-fg-muted empty:sr-only">
        {shown && shown.total > 0 ? rangeText(shown) : ''}
      </p>

      <Pagination
        label="Paginação dos deploys recentes"
        page={Math.min(page, pages)}
        pages={pages}
        busy={busy}
        onPage={(next) => void setPage(next)}
      />

      <p className="text-[13px] text-fg-muted">
        Um deploy ligado a um ambiente e a um serviço cadastrados atualiza a branch e a data do
        serviço no board, se ninguém as digitou à mão. Guardamos os {OBSERVATIONS_PER_SOURCE} mais
        recentes de cada origem.
      </p>
    </div>
  );
}

/** "Mostrando 6–10 de 47 deploys"; com um só na página, sem a faixa. */
function rangeText({ page, pageSize, total, items }: ObservationPage): string {
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;
  const range = last > first ? `${first}–${last}` : `${first}`;
  return `Mostrando ${range} de ${total} ${total === 1 ? 'deploy' : 'deploys'}`;
}

/** Ambiente, serviço e branch são texto do pipeline: em mono. */
function Observation({ item }: { item: DeployObservation }) {
  const now = new Date();
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3">
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
        <p className="flex flex-wrap gap-x-2.5 font-mono text-[13.5px] wrap-anywhere">
          <span>
            <span className="sr-only">Ambiente </span>
            {item.environment}
          </span>
          <span>
            <span className="sr-only">Serviço </span>
            {item.service}
          </span>
        </p>
        <p className="font-mono text-sm font-medium wrap-anywhere">
          <span className="sr-only">Branch </span>
          {item.branch}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Tag>{item.environmentMatched ? 'Ambiente ligado' : 'Ambiente sem correspondência'}</Tag>
        <Tag>{item.serviceMatched ? 'Serviço ligado' : 'Serviço sem correspondência'}</Tag>
        <Tag>{item.source === 'code' ? 'Lido da plataforma' : 'Aviso do pipeline'}</Tag>
      </div>
      <time
        dateTime={item.deployedAt}
        title={dataHora(new Date(item.deployedAt), now)}
        className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full"
      >
        {tempoRelativo(new Date(item.deployedAt), now)}
      </time>
    </li>
  );
}

// Do tamanho de uma página cheia, para a lista não empurrar o resto quando chegar.
const ROWS = [0, 1, 2, 3, 4];

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Carregando deploys recentes</span>
      <div className="flex flex-col">
        {ROWS.map((row) => (
          <div
            key={row}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3 md:min-h-[69px]"
          >
            <div className="flex flex-[1_1_220px] flex-col gap-2.5 py-1">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
            <Skeleton className="h-[22px] w-28" />
            <Skeleton className="h-[22px] w-24" />
            <Skeleton className="h-3.5 w-12 max-md:basis-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
