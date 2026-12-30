import type { BlockInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

export const useBlock = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<BlockInput>(environment, 'block', callbacks);
