import type { JoinRequest, Member, PendingInvite } from '@env/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { useJoinRequests } from '../../join/hooks/useJoinRequests';
import type { Confirmation } from '../utils/types';
import { useMembers } from './useMembers';

export const useMembersPage = () => {
  const member = useMember();
  const query = useMembers();
  const requests = useJoinRequests();
  const peopleHeading = useRef<HTMLHeadingElement>(null);
  const invitesHeading = useRef<HTMLHeadingElement>(null);
  const requestsHeading = useRef<HTMLHeadingElement>(null);
  // O estado fica na página: o modal continua aberto mesmo quando a linha de origem some.
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const close = useCallback(() => setConfirmation(null), []);
  const canManage = member?.role === 'admin';
  // Quem deixa de ser admin perde o modal, e ele não volta se o papel voltar.
  if (!canManage && confirmation) close();

  // Quem deixa de ser admin vê o formulário sumir. Se o foco estava nele, vai para a lista.
  const couldManage = useRef(canManage);
  useEffect(() => {
    const lostRole = couldManage.current && !canManage;
    couldManage.current = canManage;
    if (lostRole && document.activeElement === document.body) peopleHeading.current?.focus();
  }, [canManage]);

  // A nova tentativa deu certo e a faixa sumiu com o foco nela: ele vai para a lista.
  const rescueTarget = useCallback(() => peopleHeading.current, []);
  const rescueRetry = useRescueFocus(rescueTarget);

  const { data, isFetching, refetch } = query;
  const onRetry = useCallback(() => void refetch(), [refetch]);
  const retry = useMemo(() => ({ retrying: isFetching, onRetry }), [isFetching, onRetry]);

  const { refetch: refetchRequests } = requests;
  const retryRequests = useCallback(() => void refetchRequests(), [refetchRequests]);

  const openApprove = useCallback(
    (request: JoinRequest) => setConfirmation({ kind: 'approve', request }),
    [],
  );
  const openReject = useCallback(
    (request: JoinRequest) => setConfirmation({ kind: 'reject', request }),
    [],
  );
  const openCancel = useCallback(
    (invite: PendingInvite) => setConfirmation({ kind: 'cancel', invite }),
    [],
  );
  const openRemove = useCallback(
    (target: Member) => setConfirmation({ kind: 'remove', member: target }),
    [],
  );
  const openRole = useCallback(
    (target: Member) => setConfirmation({ kind: 'role', member: target }),
    [],
  );
  const memberActions = useMemo(
    () => (canManage ? { onChangeRole: openRole, onRemove: openRemove } : undefined),
    [canManage, openRole, openRemove],
  );

  return {
    member,
    data,
    stale: !!data && query.isError,
    failedToLoad: !data && query.failedToLoad,
    loading: !data && !query.failedToLoad,
    retry,
    rescueRetry,
    canManage,
    requests: requests.data,
    requestsFailed: !requests.data && requests.failedToLoad,
    retryingRequests: requests.isFetching,
    retryRequests,
    peopleHeading,
    invitesHeading,
    requestsHeading,
    memberActions,
    onCancelInvite: canManage ? openCancel : undefined,
    confirmation,
    /** O alvo da confirmação é a própria pessoa. */
    self:
      !!confirmation && 'member' in confirmation && confirmation.member.userId === member?.user.id,
    close,
    openApprove,
    openReject,
  };
};
