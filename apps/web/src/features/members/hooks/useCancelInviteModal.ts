import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { CancelInviteModalProps } from '../utils/types';
import { useCancelInvite } from './useCancelInvite';

export const useCancelInviteModal = ({
  invite,
  onClose,
}: Pick<CancelInviteModalProps, 'invite' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const cancel = useCancelInvite(invite.id, () => close.succeed(true));
  const { mutate } = cancel;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, cancel, run };
};
