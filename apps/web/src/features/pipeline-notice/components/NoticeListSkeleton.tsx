import { Skeleton } from '../../../components/ui/Skeleton';
import { SKELETON_ROWS } from '../utils/constants';

export const NoticeListSkeleton = () => (
  <div role="status" aria-busy="true">
    <span className="sr-only">Carregando deploys recentes</span>
    <div className="flex flex-col">
      {SKELETON_ROWS.map((row) => (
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
