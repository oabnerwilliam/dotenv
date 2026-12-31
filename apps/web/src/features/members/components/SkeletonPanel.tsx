import { Skeleton } from '../../../components/ui/Skeleton';
import type { SkeletonPanelProps } from '../utils/types';

export const SkeletonPanel = ({ titleWidth, rows, avatar }: SkeletonPanelProps) => (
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
