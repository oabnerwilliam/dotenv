import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { MemberListProps } from '../utils/types';

export const useMemberList = ({ headingRef }: Pick<MemberListProps, 'headingRef'>) => {
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescue = useRescueFocus(rescueTarget);

  return { rescue };
};
