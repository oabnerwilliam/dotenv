import type { DismissDeployNoticeInput } from '@env/shared';
import type { ActionCallbacks, ActionTarget } from '../utils/types';
import { useEnvironmentAction } from './useEnvironmentAction';

/** "Foi engano": dispensa o aviso de deploy em ambiente reservado. */
export const useDismissDeployNotice = (environment: ActionTarget, callbacks: ActionCallbacks) =>
  useEnvironmentAction<DismissDeployNoticeInput>(environment, 'deploy-notice/dismiss', callbacks);
