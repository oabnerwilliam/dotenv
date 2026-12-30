import { Skeleton } from '../../../components/ui/Skeleton';

export const CardSkeleton = () => (
  <div className="flex flex-col gap-3.5 rounded-md border border-line bg-surface p-4">
    <div className="flex justify-between gap-2">
      <Skeleton className="h-7 w-24" />
      <Skeleton className="h-[22px] w-14" />
    </div>
    <Skeleton className="h-3.5 w-[55%]" />
    <Skeleton className="h-3.5 w-[70%]" />
    <Skeleton className="h-3.5 w-2/5" />
    <Skeleton className="h-3.5 w-[62%]" />
  </div>
);
