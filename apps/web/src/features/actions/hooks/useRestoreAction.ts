import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { displayError, isGone } from '../../../lib/mutations';
import { useSettle } from '../../environment/inline/inlineEditsContext';
import type { RestoreActionProps } from '../utils/types';

export const useRestoreAction = ({ environment, restore }: RestoreActionProps) => {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const settle = useSettle();
  const { mutate, isPending } = restore;

  const run = useCallback(async () => {
    if (locked.current) return;
    locked.current = true;
    setFailure(null);
    // Um campo alterado salva antes, e a ação leva a versão que ficou.
    const current = await settle(environment);
    if (!current) {
      locked.current = false;
      return;
    }
    mutate(
      { version: current.version },
      {
        // No sucesso o botão costuma sumir, mas se continuar na tela volta a valer.
        onSettled: () => {
          locked.current = false;
        },
        onError: (error) => {
          if (!isGone(error) && error instanceof ApiError && error.code !== 'STATE_CHANGED') {
            setFailure(displayError(error).message);
          }
        },
      },
    );
  }, [environment, mutate, settle]);

  return { run, isPending, failure };
};
