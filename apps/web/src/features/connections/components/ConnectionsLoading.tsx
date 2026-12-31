import { Skeleton } from '../../../components/ui/Skeleton';
import { SKELETON_ROWS } from '../utils/constants';

/** O que a tela mostra enquanto a lista não chega. */
export const ConnectionsLoading = () => (
  <div role="status" aria-busy="true">
    <span className="sr-only">Carregando conexões</span>
    <div
      aria-hidden="true"
      className="flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5"
    >
      <Skeleton className="h-5 w-[200px]" />
      <div className="flex flex-col">
        {SKELETON_ROWS.map(([first, second]) => (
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
