import { Skeleton } from '../../../components/ui/Skeleton';
import { ROW_CLASS, SKELETON_ROWS } from '../utils/constants';

export const RowsSkeleton = () => (
  <div className="flex flex-col">
    {SKELETON_ROWS.map((row) => (
      <div key={row} className={ROW_CLASS}>
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-[22px] w-14" />
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="ml-auto h-11 w-[88px]" />
      </div>
    ))}
  </div>
);
