import type { RestoreServiceInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

/** "Restaurar": a branch e a data do serviço voltam ao último deploy detectado. */
export const useRestoreService = (
  environment: ActionTarget,
  serviceId: string,
  callbacks: ActionCallbacks,
) =>
  useEnvironmentAction<RestoreServiceInput>(
    environment,
    `services/${encodeURIComponent(serviceId)}/restore`,
    callbacks,
  );
