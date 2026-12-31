import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { nextRole, roleActionLabel } from '../utils/functions';
import type { ChangeRoleModalProps } from '../utils/types';
import { useChangeRole } from './useChangeRole';

export const useChangeRoleModal = ({
  member,
  self,
  onClose,
}: Pick<ChangeRoleModalProps, 'member' | 'self' | 'onClose'>) => {
  const close = useModalClose(onClose);
  // O botão continua na linha com o rótulo novo, a não ser que a pessoa perca as próprias ações.
  const change = useChangeRole(member.id, self, () => close.succeed(self));
  const role = nextRole(member.role);
  const label = roleActionLabel(member.role);
  const { mutate } = change;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(role, options),
    [mutate, role],
  );

  return { close, change, role, label, run };
};
