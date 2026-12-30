import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { EnvAction } from '../../actions/utils/types';
import type { EnvActionsProps } from '../utils/types';
import { useSettle } from './useSettle';

export const useEnvActions = ({
  environment,
  onActionChange,
  // Com `Ref` no nome, o lint sabe que o `.current` é lido na hora, e não uma dependência.
  fallbackFocus: fallbackRef,
}: EnvActionsProps) => {
  // Desbloquear, ou uma atualização do board, faz o botão focado sumir: o foco vai ao "Fechar",
  // e não ao `body`.
  const rescueTarget = useCallback(() => fallbackRef.current, [fallbackRef]);
  const rescue = useRescueFocus(rescueTarget);
  const settle = useSettle();
  // Um campo alterado salva antes: o modal da ação abre sobre o ambiente já gravado.
  const open = useCallback(
    async (action: EnvAction) => {
      if (await settle(environment)) onActionChange(action);
    },
    [settle, environment, onActionChange],
  );
  const reserve = useCallback(() => void open('reservar'), [open]);
  const release = useCallback(() => void open('liberar'), [open]);
  const block = useCallback(() => void open('bloquear'), [open]);

  return { rescue, reserve, release, block };
};
