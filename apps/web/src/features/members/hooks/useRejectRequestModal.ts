import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useRejectRequest } from '../../join/hooks/useRejectRequest';
import type { RejectRequestModalProps } from '../utils/types';

export const useRejectRequestModal = ({
  request,
  onClose,
}: Pick<RejectRequestModalProps, 'request' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const reject = useRejectRequest(request.id, () => close.succeed(true));
  const { mutate } = reject;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, reject, run };
};
