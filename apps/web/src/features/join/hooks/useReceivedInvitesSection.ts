import { useCallback } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { ReceivedInvitesProps } from '../utils/types';
import { useReceivedInvites } from './useReceivedInvites';

export const useReceivedInvitesSection = ({
  headingRef,
}: Pick<ReceivedInvitesProps, 'headingRef'>) => {
  const query = useReceivedInvites();
  // Aceitar ou recusar tira a linha da tela: o foco vai ao título da seção, não ao `body`.
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescue = useRescueFocus(rescueTarget);
  const { data: invites, isFetching, refetch, failedToLoad } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  return {
    invites,
    loading: !invites && !failedToLoad,
    failed: !invites && failedToLoad,
    retrying: isFetching,
    retry,
    rescue,
  };
};
