import { Button } from '../../../components/ui/Button';
import { useDismissDeployButton } from '../hooks/useDismissDeployButton';
import type { EnvironmentSectionProps } from '../utils/types';

/** "Foi engano" é um clique, sem confirmação: nada é apagado, e um deploy novo traz o aviso de volta. */
export const DismissDeployButton = (props: EnvironmentSectionProps) => {
  const { dismiss, isPending, failure } = useDismissDeployButton(props);

  return (
    <>
      <Button
        variant="ghost"
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={isPending}
        onClick={dismiss}
        className="max-md:basis-full"
      >
        Foi engano
      </Button>
      {failure && (
        <p role="alert" className="w-full text-[13.5px] text-uso">
          Não foi possível dispensar o aviso: {failure}
        </p>
      )}
    </>
  );
};
