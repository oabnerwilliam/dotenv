import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { displayError, isGone } from '../../../lib/mutations';
import { useSettle } from '../../environment/inline/inlineEditsContext';
import type { UseButtonProps } from '../utils/types';
import { useUse } from './useUse';

export const useUseButton = ({ environment, onChanged }: UseButtonProps) => {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela
  // mudar. Só a falha libera: no sucesso a resposta troca o ambiente no cache e o botão some.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (falta o Dev, rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const { mutate, isPending } = useUse(environment, { onChanged });
  const settle = useSettle();
  // O que a pessoa viu ao abrir: a API recusa se algo mudou desde então.
  const reservationId = environment.reservation?.id ?? null;

  const use = useCallback(async () => {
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
      { expectedReservationId: reservationId, version: current.version },
      {
        onError: (error) => {
          locked.current = false;
          if (!isGone(error) && error instanceof ApiError) {
            setFailure(displayError(error).message);
          }
        },
      },
    );
  }, [environment, mutate, reservationId, settle]);

  return { use, isPending, failure };
};
