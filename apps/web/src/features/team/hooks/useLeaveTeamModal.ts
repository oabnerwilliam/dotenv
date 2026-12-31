import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { ApiError } from '../../../lib/api';
import type { LeaveTeamModalProps } from '../utils/types';
import { useLeaveTeam } from './useLeaveTeam';

export const useLeaveTeamModal = ({ onClose }: Pick<LeaveTeamModalProps, 'onClose'>) => {
  const close = useModalClose(onClose);
  // Sair tira a pessoa desta tela: o guard de rota a leva à escolha de equipe.
  const leave = useLeaveTeam(() => close.succeed(true));
  // O único admin com mais gente na equipe não pode sair: a API recusa com `STATE_CHANGED`. Não
  // vale qualquer 409 (a trava da equipe não obtida no prazo também é 409, e aí é só tentar de novo).
  const lastAdmin = leave.error instanceof ApiError && leave.error.code === 'STATE_CHANGED';
  const { mutate } = leave;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, leave, lastAdmin, run };
};
