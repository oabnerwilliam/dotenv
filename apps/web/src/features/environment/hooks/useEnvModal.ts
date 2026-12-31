import { canRelease, canUse } from '@env/shared';
import { useCallback } from 'react';
import { useMember } from '../../../lib/auth';
import { useProject } from '../../projects/hooks/useProject';
import { memberMay } from '../utils/functions';
import type { EnvModalProps } from '../utils/types';
import { useActionGate } from './useActionGate';
import { useInlineEditsController } from './useInlineEditsController';
import { useModalClosing } from './useModalClosing';

export const useEnvModal = ({
  environment,
  action,
  onActionChange,
  onChanged,
  onClose,
  onReload,
}: EnvModalProps) => {
  const member = useMember();
  const { slug } = useProject();
  // Livre reserva; livre e reservado marcam "em uso" e reservado e em uso liberam, se a pessoa
  // puder; todos menos o bloqueado bloqueiam. Bloqueado só desbloqueia.
  const mayRelease = memberMay(canRelease, environment, member);
  const mayUse = memberMay(canUse, environment, member);
  const allowedAction = useActionGate({
    action,
    status: environment.status,
    mayRelease,
    knowsMember: member !== undefined,
    onChanged,
  });
  const { present, closeButton, rescueRetry, rescueNotice, close } = useModalClosing(onClose);
  const { value: edits, announcement } = useInlineEditsController(environment, onReload, present);

  const changeOpen = useCallback(
    (open: boolean) => {
      if (open || !present) return;
      // Sem campo aberto, fecha na hora: um segundo Esc logo depois já acha o endereço novo.
      if (!edits.hasOpen()) close();
      // Um campo aberto salva antes; se não salvar, o modal fica, com o erro.
      else void edits.settle(environment).then((settled) => settled && close());
    },
    [present, edits, environment, close],
  );
  const closeAction = useCallback(() => onActionChange(null), [onActionChange]);

  return {
    slug,
    linkPath: `/p/${slug}/ambientes/${environment.slug}`,
    mayRelease,
    mayUse,
    // Os modais de ação não animam: saem na hora, com o endereço.
    openAction: present ? allowedAction : null,
    closeButton,
    rescueRetry,
    rescueNotice,
    edits,
    announcement,
    changeOpen,
    closeAction,
  };
};
