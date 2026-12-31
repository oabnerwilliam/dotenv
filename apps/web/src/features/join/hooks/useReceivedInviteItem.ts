import { useCallback, useMemo } from 'react';
import { displayError } from '../../../lib/mutations';
import type { ReceivedInviteItemProps } from '../utils/types';
import { useAcceptInvite } from './useAcceptInvite';
import { useDeclineInvite } from './useDeclineInvite';

export const useReceivedInviteItem = ({ invite }: ReceivedInviteItemProps) => {
  const accept = useAcceptInvite(invite.id);
  const decline = useDeclineInvite(invite.id);
  // Aceitar e recusar não andam juntos; o desativado é só `aria-disabled`, para o foco ficar.
  const busy = accept.isPending || accept.isSuccess || decline.isPending;
  const error = accept.error ?? decline.error;
  const failure = useMemo(() => (error ? displayError(error) : null), [error]);
  const { mutate: acceptMutate } = accept;
  const { mutate: declineMutate } = decline;
  const acceptInvite = useCallback(() => {
    if (!busy) acceptMutate();
  }, [busy, acceptMutate]);
  const declineInvite = useCallback(() => {
    if (!busy) declineMutate();
  }, [busy, declineMutate]);

  return { busy, failure, acceptInvite, declineInvite };
};
