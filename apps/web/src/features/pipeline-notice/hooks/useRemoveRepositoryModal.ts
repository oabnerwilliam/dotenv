import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { RemoveRepositoryModalProps } from '../utils/types';
import { useRemoveRepository } from './useRemoveRepository';

export const useRemoveRepositoryModal = ({
  repository,
  onClose,
}: Pick<RemoveRepositoryModalProps, 'repository' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const remove = useRemoveRepository(repository.id, () => close.succeed(true));
  const { mutate } = remove;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, remove, run };
};
