import type { EnvironmentView } from '@env/shared';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ApiError } from '../../lib/api';
import { displayError, isGone } from '../../lib/mutations';
import { useUnblock } from './useEnvironmentAction';

type UnblockButtonProps = {
  environment: EnvironmentView;
  /** O bloqueio mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  className?: string;
};

/** Desbloquear é um clique, sem modal: não há o que perguntar. */
export function UnblockButton({ environment, onChanged, className }: UnblockButtonProps) {
  // Uma referência, e não a situação da mutação: vale já no segundo clique, antes de a tela
  // mudar. Só a falha libera: no sucesso a resposta troca o ambiente no cache e o botão some.
  const locked = useRef(false);
  // O que não é "o ambiente mudou" (rede, servidor): a pessoa vê e pode tentar de novo.
  const [failure, setFailure] = useState<string | null>(null);
  const unblock = useUnblock(environment, { onChanged });
  const blockId = environment.block?.id;

  return (
    <>
      <Button
        variant="green"
        prompt
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={unblock.isPending}
        onClick={() => {
          if (locked.current || !blockId) return;
          locked.current = true;
          setFailure(null);
          unblock.mutate(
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
        }}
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
}
