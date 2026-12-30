import { Button } from '../../../components/ui/Button';
import { useUnblockButton } from '../hooks/useUnblockButton';
import type { UnblockButtonProps } from '../utils/types';

/** Desbloquear é um clique, sem modal: não há o que perguntar. */
export const UnblockButton = (props: UnblockButtonProps) => {
  const { className } = props;
  const { unblock, isPending, failure } = useUnblockButton(props);

  return (
    <>
      <Button
        variant="green"
        prompt
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={isPending}
        onClick={unblock}
        className={className}
      >
        Desbloquear
      </Button>
      {failure && (
        <p role="alert" className="w-full text-[13.5px] text-uso">
          Não foi possível desbloquear: {failure}
        </p>
      )}
    </>
  );
};
