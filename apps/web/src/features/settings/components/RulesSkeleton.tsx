import { Skeleton } from '../../../components/ui/Skeleton';

export const RulesSkeleton = () => (
  <div className="flex flex-col gap-4">
    <Skeleton className="h-12 w-full" />
    <Skeleton className="h-12 w-full" />
    <Skeleton className="h-12 w-[260px] max-w-full" />
  </div>
);
