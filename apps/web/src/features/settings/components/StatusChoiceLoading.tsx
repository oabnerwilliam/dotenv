import { Skeleton } from '../../../components/ui/Skeleton';

/** O desenho dos chips enquanto a lista não vem; o texto fica no `StatusChoiceNotice`. */
export const StatusChoiceLoading = () => (
  <div aria-hidden="true" className="flex flex-wrap gap-2">
    <Skeleton className="h-11 w-24" />
    <Skeleton className="h-11 w-24" />
    <Skeleton className="h-11 w-24" />
  </div>
);
