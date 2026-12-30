import type { UnblockInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

export const useUnblock = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<UnblockInput>(environment, 'unblock', callbacks);
