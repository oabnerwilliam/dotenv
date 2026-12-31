import { ENVIRONMENT_LIMIT, type Environment } from '@env/shared';
import { useCallback, useRef, useState } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import { ENVIRONMENT_LIMIT_MESSAGE } from '../utils/constants';
import type { EnvironmentsOpen } from '../utils/types';
import { useEnvironments } from './useEnvironments';

export const useEnvironmentsPanel = () => {
  const query = useEnvironments();
  const hasCodeConnection = !!useProjectConnections().data?.code;
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<EnvironmentsOpen | null>(null);
  const close = useCallback(() => setOpen(null), []);
  // A linha com o foco saiu da lista numa atualização: ele vai para o título.
  const rescueTarget = useCallback(() => heading.current, []);
  const rescueRow = useRescueFocus(rescueTarget);
  const { data } = query;
  // A lista só traz os ativos, que são os que contam no limite.
  const full = !!data && data.length >= ENVIRONMENT_LIMIT;

  const openCreate = useCallback(() => setOpen({ kind: 'create' }), []);
  const openImport = useCallback(() => {
    if (!full) setOpen({ kind: 'import' });
  }, [full]);
  const openEdit = useCallback(
    (environment: Environment) => setOpen({ kind: 'edit', environment }),
    [],
  );
  const openArchive = useCallback(
    (environment: Environment) => setOpen({ kind: 'archive', environment }),
    [],
  );

  return {
    query,
    data,
    heading,
    rescueRow,
    hasCodeConnection,
    full,
    addBlocked: full ? ENVIRONMENT_LIMIT_MESSAGE : undefined,
    open,
    close,
    openCreate,
    openImport,
    openEdit,
    openArchive,
  };
};
