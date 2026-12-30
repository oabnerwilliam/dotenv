import type { ReserveInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

export const useReserve = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<ReserveInput>(environment, 'reservation', callbacks);
