import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { PanelStatesProps } from '../utils/types';

export const usePanelStates = ({
  query,
  heading: headingRef,
}: Pick<PanelStatesProps, 'query' | 'heading'>) => {
  // O sufixo `Ref` diz ao lint que isto é uma referência, lida só na hora do resgate.
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescueRetry = useRescueFocus(rescueTarget);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  return { rescueRetry, loaded: query.data !== undefined, retry };
};
