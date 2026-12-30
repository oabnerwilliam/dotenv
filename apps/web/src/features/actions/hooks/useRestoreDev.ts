import type { RestoreDevInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

/** "Restaurar" o Dev: ele volta ao responsável do ticket no gerenciador de tarefas. */
export const useRestoreDev = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<RestoreDevInput>(environment, 'dev/restore', callbacks);
