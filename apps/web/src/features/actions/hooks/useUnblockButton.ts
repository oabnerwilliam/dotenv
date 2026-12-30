import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { displayError, isGone } from '../../../lib/mutations';
import type { UnblockButtonProps } from '../utils/types';
import { useUnblock } from './useUnblock';

export const useUnblockButton = ({ environment, onChanged }: UnblockButtonProps) => {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela
  // mudar. Só a falha libera: no sucesso a resposta troca o ambiente no cache e o botão some.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const { mutate, isPending } = useUnblock(environment, { onChanged });
  const blockId = environment.block?.id;

  const unblock = useCallback(() => {
    if (locked.current || !blockId) return;
    locked.current = true;
    setFailure(null);
    mutate(
      { expectedBlockId: blockId },
      {
        onError: (error) => {
          locked.current = false;
          if (!isGone(error) && error instanceof ApiError) {
            setFailure(displayError(error).message);
          }
        },
      },
    );
  }, [blockId, mutate]);

  return { unblock, isPending, failure };
};
