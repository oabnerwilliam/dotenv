import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { JoinRequestListProps } from '../utils/types';

export const useJoinRequestList = ({ headingRef }: Pick<JoinRequestListProps, 'headingRef'>) => {
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescue = useRescueFocus(rescueTarget);

  return { rescue };
};
