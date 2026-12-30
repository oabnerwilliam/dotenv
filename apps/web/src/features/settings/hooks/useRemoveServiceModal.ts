import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { RemoveServiceModalProps } from '../utils/types';
import { useRemoveService } from './useRemoveService';

export const useRemoveServiceModal = ({
  service,
  onClose,
}: Pick<RemoveServiceModalProps, 'service' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const remove = useRemoveService(service.id, () => close.succeed(true));
  const { mutate } = remove;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, remove, run };
};
