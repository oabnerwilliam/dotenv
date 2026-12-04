// O que a tela mostra enquanto a lista não chega, ou quando a consulta falha.
import { Banner } from '../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';

const ROWS = [
  ['w-[40%]', 'w-[60%]'],
  ['w-[50%]', 'w-[55%]'],
] as const;

export function ConnectionsLoading() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Carregando conexões</span>
      <div
        aria-hidden="true"
        className="flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5"
      >
        <Skeleton className="h-5 w-[200px]" />
        <div className="flex flex-col">
          {ROWS.map(([first, second]) => (
            <div
              key={first}
              className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle py-3"
            >
              <div className="flex min-w-0 flex-1 basis-[260px] flex-col gap-2">
                <Skeleton className={`h-3.5 ${first}`} />
                <Skeleton className={`h-3 ${second}`} />
              </div>
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Falhou e não há nada para mostrar. */
export function ConnectionsError(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível carregar as conexões"
      actions={<RetryButton {...props} />}
    >
      Confira sua conexão e tente de novo.
    </Banner>
  );
}

/** Falhou ao atualizar: a tela continua com o que já tinha, e a faixa avisa. */
export function ConnectionsStale(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível atualizar as conexões"
      actions={<RetryButton {...props} />}
    >
      Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
    </Banner>
  );
}
