import { useCallback, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import { displayError } from '../../../lib/mutations';
import type { RefreshReadingProps } from '../utils/types';

export const useRefreshReadingButton = ({ refresh }: Pick<RefreshReadingProps, 'refresh'>) => {
  const member = useMember();
  // Sem a sessão carregada (`member` vazio), não se afirma nada sobre o papel.
  const isAdmin = member?.role === 'admin';
  // Uma referência, e não `isPending`: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const [done, setDone] = useState(false);

  const { mutate } = refresh;
  const update = useCallback(() => {
    if (locked.current) return;
    locked.current = true;
    setDone(false);
    mutate(undefined, {
      onSuccess: () => setDone(true),
      onSettled: () => {
        locked.current = false;
      },
    });
  }, [mutate]);

  return {
    isAdmin,
    isMember: !!member,
    done,
    update,
    failure: refresh.error && displayError(refresh.error).message,
  };
};
