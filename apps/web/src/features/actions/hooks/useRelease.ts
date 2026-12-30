import type { ReleaseInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

export const useRelease = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<ReleaseInput>(environment, 'release', callbacks);
