import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { displayError, isGone } from '../../../lib/mutations';
import { useDismissDeployNotice } from '../../actions/hooks/useDismissDeployNotice';
import type { EnvironmentSectionProps } from '../utils/types';

export const useDismissDeployButton = ({ environment, onChanged }: EnvironmentSectionProps) => {
  // O deploy já respondido. Uma referência, e não a situação da mutação: vale já no segundo
  // clique, antes de a tela mudar. Guardar qual deploy deixa o botão valer se chegar um novo.
  const answered = useRef<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { mutate, isPending } = useDismissDeployNotice(environment, { onChanged });
  const { reservation, reservedDeployAt } = environment;

  const dismiss = useCallback(() => {
    if (!reservation || !reservedDeployAt || answered.current === reservedDeployAt) return;
    answered.current = reservedDeployAt;
    setFailure(null);
    // A reserva e o deploy que a pessoa viu: a API recusa se algo mudou desde então.
    mutate(
      { expectedReservationId: reservation.id, deployAt: reservedDeployAt },
      {
        onError: (error) => {
          answered.current = null;
          if (!isGone(error) && error instanceof ApiError) {
            setFailure(displayError(error).message);
          }
        },
      },
    );
  }, [reservation, reservedDeployAt, mutate]);

  return { dismiss, isPending, failure };
};
