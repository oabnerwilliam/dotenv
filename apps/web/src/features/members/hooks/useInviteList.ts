import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { InviteListProps } from '../utils/types';

export const useInviteList = ({ headingRef }: Pick<InviteListProps, 'headingRef'>) => {
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescue = useRescueFocus(rescueTarget);

  return { rescue };
};
