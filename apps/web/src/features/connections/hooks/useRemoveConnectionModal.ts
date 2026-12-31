import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { RemoveConnectionModalProps } from '../utils/types';
import { useRemoveConnection } from './useRemoveConnection';

export const useRemoveConnectionModal = ({
  connection,
  onClose,
}: Pick<RemoveConnectionModalProps, 'connection' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const remove = useRemoveConnection(connection.id, () => close.succeed(true));
  const { mutate } = remove;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, remove, run };
};
