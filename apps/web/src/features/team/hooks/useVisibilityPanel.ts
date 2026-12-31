import { useCallback, useId, useMemo } from 'react';
import { useMember } from '../../../lib/auth';
import { displayError } from '../../../lib/mutations';
import { useSetDiscoverable } from './useSetDiscoverable';

export const useVisibilityPanel = () => {
  const member = useMember();
  const save = useSetDiscoverable();
  const hintId = useId();
  // Enquanto grava, a chave já mostra o valor pedido; se falhar, volta ao que a API tinha.
  const discoverable = save.isPending ? save.variables : (member?.team.discoverable ?? false);
  const failure = useMemo(() => (save.error ? displayError(save.error) : null), [save.error]);
  const { mutate } = save;
  const change = useCallback((next: boolean) => mutate(next), [mutate]);

  return {
    member,
    isAdmin: member?.role === 'admin',
    discoverable,
    saving: save.isPending,
    failure,
    change,
    hintId,
  };
};
