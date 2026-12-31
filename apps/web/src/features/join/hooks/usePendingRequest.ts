import { useCallback, useMemo } from 'react';
import { displayError } from '../../../lib/mutations';
import type { PendingRequestProps } from '../utils/types';
import { useCancelJoinRequest } from './useCancelJoinRequest';

export const usePendingRequest = ({ request }: PendingRequestProps) => {
  const cancel = useCancelJoinRequest(request.id);
  const busy = cancel.isPending || cancel.isSuccess;
  const { mutate, error } = cancel;
  const cancelRequest = useCallback(() => {
    if (!busy) mutate();
  }, [busy, mutate]);
  const failure = useMemo(() => (error ? displayError(error) : null), [error]);

  return { busy, failure, cancelRequest };
};
