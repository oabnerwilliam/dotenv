import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { RemoveMemberModalProps } from '../utils/types';
import { useRemoveMember } from './useRemoveMember';

export const useRemoveMemberModal = ({
  member,
  self,
  onClose,
}: Pick<RemoveMemberModalProps, 'member' | 'self' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const remove = useRemoveMember(member.id, self, () => close.succeed(true));
  const { mutate } = remove;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, remove, run };
};
