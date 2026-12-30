import { Skeleton } from '../../../components/ui/Skeleton';
import { HINT_CLASS } from '../utils/constants';

export const StatusChoiceLoading = () => (
  <>
    <div aria-hidden="true" className="flex flex-wrap gap-2">
      <Skeleton className="h-11 w-24" />
      <Skeleton className="h-11 w-24" />
      <Skeleton className="h-11 w-24" />
    </div>
    <p role="status" className={HINT_CLASS}>
      Carregando os status…
    </p>
  </>
);
