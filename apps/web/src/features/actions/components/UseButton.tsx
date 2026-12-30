import { Button } from '../../../components/ui/Button';
import { useUseButton } from '../hooks/useUseButton';
import type { UseButtonProps } from '../utils/types';

/**
 * "Usar" é um clique, sem modal: nada se perde (ticket, Dev e QA ficam). Vale para ambiente livre
 * ou reservado; num reservado a reserva acaba no mesmo passo.
 */
export const UseButton = (props: UseButtonProps) => {
  const { className, children = 'Usar' } = props;
  const { use, isPending, failure } = useUseButton(props);

  return (
    <>
      <Button
        variant="red"
        prompt
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={isPending}
        onClick={use}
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
};
