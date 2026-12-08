import type { EnvironmentServiceView, EnvironmentView } from '@env/shared';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ApiError } from '../../lib/api';
import { displayError, isGone } from '../../lib/mutations';
import { useRestoreService } from './useEnvironmentAction';

type RestoreButtonProps = {
  environment: EnvironmentView;
  service: EnvironmentServiceView;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

/**
 * "Restaurar" é um clique, sem modal: a branch e a data voltam ao deploy detectado, e o serviço
 * volta a seguir os deploys. No sucesso o botão some (o serviço sai do manual).
 */
export function RestoreButton({ environment, service, onChanged }: RestoreButtonProps) {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const restore = useRestoreService(environment, service.serviceId, { onChanged });

  return (
    <>
      <Button
        variant="ghost"
        size="row"
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={restore.isPending}
        // O resgate do foco sabe para qual linha voltar.
        data-restore={service.serviceId}
        onClick={() => {
          if (locked.current) return;
          locked.current = true;
          setFailure(null);
          restore.mutate(
            { version: environment.version },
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
        }}
        // O nome fica o mesmo durante o envio (o `aria-disabled` diz que está ocupado) e leva o
        // serviço: numa tabela com vários, "Restaurar" sozinho não diz qual.
        aria-label={`Restaurar a branch de ${service.name}`}
        className="text-[13px]"
      >
        {restore.isPending ? 'Restaurando…' : 'Restaurar'}
      </Button>
      {failure && (
        <p role="alert" className="text-[13px] text-uso">
          Não foi possível restaurar: {failure}
        </p>
      )}
    </>
  );
}
