// O que a tela mostra enquanto as listas não chegam, ou quando a consulta falha.
import { Banner } from '../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';

/** Larguras das duas barras de cada linha, imitando nome e e-mail. */
const MEMBER_ROWS = [
  ['w-[40%]', 'w-[60%]'],
  ['w-[50%]', 'w-[70%]'],
  ['w-[45%]', 'w-[55%]'],
] as const;
const INVITE_ROWS = [['w-[55%]', 'w-[40%]']] as const;

type SkeletonPanelProps = {
  titleWidth: string;
  rows: readonly (readonly [string, string])[];
  avatar?: boolean;
};

function SkeletonPanel({ titleWidth, rows, avatar }: SkeletonPanelProps) {
  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5"
    >
      <Skeleton className={`h-5 ${titleWidth}`} />
      <div className="flex flex-col">
        {rows.map(([first, second]) => (
          <div
            key={first}
            className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle py-3 last:pb-0"
          >
            <div className="flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-[260px]">
              {avatar && <Skeleton className="size-8 shrink-0" />}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className={`h-3.5 ${first}`} />
                <Skeleton className={`h-3 ${second}`} />
              </div>
            </div>
            <span className="shrink-0 md:w-[72px]">
              <Skeleton className="h-[22px] w-14" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MembersLoading() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Carregando membros</span>
      <SkeletonPanel titleWidth="w-40" rows={MEMBER_ROWS} avatar />
      <SkeletonPanel titleWidth="w-[180px]" rows={INVITE_ROWS} />
    </div>
  );
}

/** Falhou e não há nada para mostrar. */
export function MembersError(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível carregar os membros"
      actions={<RetryButton {...props} />}
    >
      Confira sua conexão e tente de novo.
    </Banner>
  );
}

/** Falhou ao atualizar: a tela continua com o que já tinha, e a faixa avisa. */
export function MembersStale(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível atualizar os membros"
      actions={<RetryButton {...props} />}
    >
      Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
    </Banner>
  );
}
