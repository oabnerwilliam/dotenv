import type { UseInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

export const useUse = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<UseInput>(environment, 'use', callbacks);
