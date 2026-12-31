import { useCallback, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import { useMembers } from '../../members/hooks/useMembers';

export const useLeaveTeamPanel = () => {
  const member = useMember();
  const members = useMembers();
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const openModal = useCallback(() => setOpen(true), []);
  const closeModal = useCallback(() => setOpen(false), []);
  const alone = members.data ? members.data.members.length === 1 : undefined;

  return { member, open, heading, openModal, closeModal, alone };
};
