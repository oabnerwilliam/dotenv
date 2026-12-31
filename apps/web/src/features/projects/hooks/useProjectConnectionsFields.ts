import type { ConnectionKind } from '@env/shared';
import { useCallback, useMemo } from 'react';
import { useMember } from '../../../lib/auth';
import { displayError } from '../../../lib/mutations';
import { useConnections } from '../../connections/hooks/useConnections';
import { NONE } from '../utils/constants';
import { optionsFor } from '../utils/functions';
import { useProjectConnections } from './useProjectConnections';
import { useSaveProjectConnections } from './useSaveProjectConnections';

export const useProjectConnectionsFields = () => {
  const member = useMember();
  const connections = useConnections();
  const chosen = useProjectConnections();
  const save = useSaveProjectConnections();
  const canChoose = member?.role === 'admin';
  const current = chosen.data;
  const list = connections.data;
  const { mutate, isPending } = save;

  const choose = useCallback(
    (kind: ConnectionKind, value: string) => {
      if (!current || isPending) return;
      const id = value === NONE ? null : value;
      mutate({
        codeConnectionId: kind === 'code' ? id : (current.code?.id ?? null),
        trackerConnectionId: kind === 'tracker' ? id : (current.tracker?.id ?? null),
      });
    },
    [current, isPending, mutate],
  );
  const chooseCode = useCallback((value: string) => choose('code', value), [choose]);
  const chooseTracker = useCallback((value: string) => choose('tracker', value), [choose]);

  const codeOptions = useMemo(() => optionsFor(list, 'code'), [list]);
  const trackerOptions = useMemo(() => optionsFor(list, 'tracker'), [list]);
  const error = useMemo(() => (save.error ? displayError(save.error) : null), [save.error]);

  return {
    failedToLoad: chosen.failedToLoad,
    loaded: current !== undefined,
    codeValue: current?.code?.id ?? NONE,
    trackerValue: current?.tracker?.id ?? NONE,
    codeOptions,
    trackerOptions,
    chooseCode,
    chooseTracker,
    canChoose,
    locked: !canChoose || isPending,
    none: (list ?? []).length === 0 && connections.isSuccess,
    saving: isPending,
    saved: save.isSuccess,
    error,
  };
};
