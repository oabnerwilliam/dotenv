// As ações do ambiente, no alto do modal. Livre reserva; livre e reservado marcam "em uso", se a
// pessoa puder; reservado e em uso liberam, se a pessoa puder; todos menos o bloqueado bloqueiam. Bloqueado desbloqueia.
import { Lock } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { UnblockButton } from '../../actions/components/UnblockButton';
import { UseButton } from '../../actions/components/UseButton';
import { useEnvActions } from '../hooks/useEnvActions';
import type { EnvActionsProps } from '../utils/types';

export const EnvActions = (props: EnvActionsProps) => {
  const { environment, mayRelease, mayUse, onChanged } = props;
  const { status } = environment;
  const { rescue, reserve, release, block } = useEnvActions(props);

  return (
    // Abaixo de 768px, um botão por linha.
    <div {...rescue} className="flex flex-wrap gap-3">
      {status === 'livre' && (
        <Button key="reserve" variant="blue" prompt onClick={reserve} className="max-md:basis-full">
          Reservar
        </Button>
      )}
      {mayUse && (
        <UseButton
          key="use"
          environment={environment}
          onChanged={onChanged}
          className="max-md:basis-full"
        />
      )}
      {mayRelease && (
        <Button
          key="release"
          variant="green"
          prompt
          onClick={release}
          className="max-md:basis-full"
        >
          Liberar
        </Button>
      )}
      {status === 'bloqueado' && (
        <UnblockButton
          key="unblock"
          environment={environment}
          onChanged={onChanged}
          className="max-md:basis-full"
        />
      )}
      {status !== 'bloqueado' && (
        <Button key="block" variant="orange" onClick={block} className="max-md:basis-full">
          <Lock aria-hidden="true" size={16} strokeWidth={1.8} />
          Bloquear
        </Button>
      )}
    </div>
  );
};
