import type { Role } from '@env/shared';
import { useCallback, useState } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useApproveRequest } from '../../join/hooks/useApproveRequest';
import type { ApproveRequestModalProps } from '../utils/types';

export const useApproveRequestModal = ({
  request,
  onClose,
}: Pick<ApproveRequestModalProps, 'request' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const [role, setRole] = useState<Role>('member');
  // A linha some da lista quando o pedido é aprovado: o foco vai ao título da seção.
  const approve = useApproveRequest(request.id, () => close.succeed(true));
  const changeRole = useCallback((value: string) => setRole(value as Role), []);
  const { mutate } = approve;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate({ role }, options),
    [mutate, role],
  );

  return { close, approve, role, changeRole, run };
};
