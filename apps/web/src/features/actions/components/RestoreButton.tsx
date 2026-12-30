import { useRestoreService } from '../hooks/useRestoreService';
import type { RestoreButtonProps } from '../utils/types';
import { RestoreAction } from './RestoreAction';

/**
 * "Restaurar" é um clique, sem modal: a branch e a data voltam ao deploy detectado, e o serviço
 * volta a seguir os deploys. No sucesso o botão some (o serviço sai do manual).
 */
export const RestoreButton = ({ environment, service, onChanged }: RestoreButtonProps) => {
  const restore = useRestoreService(environment, service.serviceId, { onChanged });

  return (
    <RestoreAction
      environment={environment}
      restore={restore}
      rescueKey={service.serviceId}
      label={`Restaurar a branch de ${service.name}`}
    />
  );
};
