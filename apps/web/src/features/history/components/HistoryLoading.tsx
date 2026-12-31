import { Skeleton } from '../../../components/ui/Skeleton';
import { ROW_GRID } from '../utils/constants';

export const HistoryLoading = () => (
  <div
    role="status"
    aria-busy="true"
    className="overflow-hidden rounded-lg border border-line bg-bg pb-2"
  >
    <span className="sr-only">Carregando o histórico</span>
    <div className="px-4 pt-4 pb-2">
      <Skeleton className="h-4 w-40" />
    </div>
    {Array.from({ length: 5 }, (_, index) => (
      <div
        key={index}
        className={`${ROW_GRID} min-h-[52px] items-center border-t border-line-subtle`}
      >
        <Skeleton className="h-4 w-10" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-5 w-14 justify-self-end" />
      </div>
    ))}
  </div>
);
