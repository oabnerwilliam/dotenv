import type { ConnectionView } from '@env/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import type { ConnectionsOpen } from '../utils/types';
import { useConnections } from './useConnections';

export const useConnectionsPage = () => {
  const member = useMember();
  const query = useConnections();
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<ConnectionsOpen | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const canManage = member?.role === 'admin';
  // Quem deixa de ser admin perde o modal, e ele não volta se o papel voltar.
  if (!canManage && open) close();

  // A linha com o foco saiu da lista: ele vai para o título.
  const rescueTarget = useCallback(() => heading.current, []);
  const rescueRow = useRescueFocus(rescueTarget);

  const { data, isFetching, refetch } = query;
  const onRetry = useCallback(() => void refetch(), [refetch]);
  const retry = useMemo(() => ({ retrying: isFetching, onRetry }), [isFetching, onRetry]);

  const openCreate = useCallback(() => setOpen({ kind: 'create' }), []);
  const openEdit = useCallback(
    (connection: ConnectionView) => setOpen({ kind: 'edit', connection }),
    [],
  );
  const openRemove = useCallback(
    (connection: ConnectionView) => setOpen({ kind: 'remove', connection }),
    [],
  );

  return {
    member,
    data,
    stale: !!data && query.isError,
    failedToLoad: !data && query.failedToLoad,
    loading: !data && !query.failedToLoad,
    retry,
    heading,
    rescueRow,
    canManage,
    open,
    close,
    openCreate,
    openEdit,
    openRemove,
  };
};
