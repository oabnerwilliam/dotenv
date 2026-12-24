import type { EnvironmentView } from '@env/shared';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { ApiError } from '../../lib/api';
import { displayError, isGone } from '../../lib/mutations';
import { useSettle } from '../environment/inline/inlineEditsContext';
import { useUse } from './useEnvironmentAction';

type UseButtonProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  className?: string;
  /** O texto do botão, quando quem o usa faz uma pergunta que ele responde. */
  children?: ReactNode;
};

/**
 * "Usar" é um clique, sem modal: nada se perde (ticket, Dev e QA ficam). Vale para ambiente livre
 * ou reservado; num reservado a reserva acaba no mesmo passo.
 */
export function UseButton({
  environment,
  onChanged,
  className,
  children = 'Usar',
}: UseButtonProps) {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela
  // mudar. Só a falha libera: no sucesso a resposta troca o ambiente no cache e o botão some.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (falta o Dev, rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const use = useUse(environment, { onChanged });
  const settle = useSettle();
  // O que a pessoa viu ao abrir: a API recusa se algo mudou desde então.
  const reservationId = environment.reservation?.id ?? null;

  return (
    <>
      <Button
        variant="red"
        prompt
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={use.isPending}
        onClick={async () => {
          if (locked.current) return;
          locked.current = true;
          setFailure(null);
          // Um campo alterado salva antes, e a ação leva a versão que ficou.
          const current = await settle(environment);
          if (!current) {
            locked.current = false;
            return;
          }
          use.mutate(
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
        }}
        className={className}
      >
        {children}
      </Button>
      {failure && (
        <p role="alert" className="w-full text-[13.5px] text-uso">
          Não foi possível usar: {failure}
        </p>
      )}
    </>
  );
}
