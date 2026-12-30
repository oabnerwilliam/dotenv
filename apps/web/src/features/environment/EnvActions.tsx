// As ações do ambiente, no alto do modal. Livre reserva; livre e reservado marcam "em uso", se a
// pessoa puder; reservado e em uso liberam, se a pessoa puder; todos menos o bloqueado bloqueiam. Bloqueado desbloqueia.
import type { EnvironmentView } from '@env/shared';
import { Lock } from 'lucide-react';
import type { RefObject } from 'react';
import { Button } from '../../components/ui/Button';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { UnblockButton } from '../actions/components/UnblockButton';
import { UseButton } from '../actions/components/UseButton';
import { useSettle } from './inline/inlineEditsContext';

type EnvActionsProps = {
  environment: EnvironmentView;
  mayRelease: boolean;
  mayUse: boolean;
  onActionChange: (action: 'reservar' | 'liberar' | 'bloquear') => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  /** Para onde o foco vai se o botão focado sumir. */
  fallbackFocus: RefObject<HTMLButtonElement | null>;
};

export function EnvActions({
  environment,
  mayRelease,
  mayUse,
  onActionChange,
  onChanged,
  fallbackFocus,
}: EnvActionsProps) {
  const { status } = environment;
  // Desbloquear, ou uma atualização do board, faz o botão focado sumir: o foco vai ao "Fechar",
  // e não ao `body`.
  const rescue = useRescueFocus(() => fallbackFocus.current);
  const settle = useSettle();
  // Um campo alterado salva antes: o modal da ação abre sobre o ambiente já gravado.
  const open = async (action: 'reservar' | 'liberar' | 'bloquear') => {
    if (await settle(environment)) onActionChange(action);
  };

  return (
    // Abaixo de 768px, um botão por linha.
    <div {...rescue} className="flex flex-wrap gap-3">
      {status === 'livre' && (
        <Button
          key="reserve"
          variant="blue"
          prompt
          onClick={() => void open('reservar')}
          className="max-md:basis-full"
        >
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
          onClick={() => void open('liberar')}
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
        <Button
          key="block"
          variant="orange"
          onClick={() => void open('bloquear')}
          className="max-md:basis-full"
        >
          <Lock aria-hidden="true" size={16} strokeWidth={1.8} />
          Bloquear
        </Button>
      )}
    </div>
  );
}
