// O aviso de deploy em ambiente reservado, no modal, com as duas respostas: "Está em uso" (a ação
// "Usar") e "Foi engano" (dispensa o aviso até o próximo deploy). Quem pode é quem pode usar.
import { canUse, type EnvironmentView, RESERVED_DEPLOY_NOTICE } from '@env/shared';
import { TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ApiError } from '../../lib/api';
import { useMember } from '../../lib/auth';
import { displayError, isGone } from '../../lib/mutations';
import { UseButton } from '../actions/components/UseButton';
import { useDismissDeployNotice } from '../actions/hooks/useDismissDeployNotice';
import { Note } from './Note';

type ReservedDeployNoteProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

export function ReservedDeployNote({ environment, onChanged }: ReservedDeployNoteProps) {
  const member = useMember();
  const mayAnswer = Boolean(
    member && canUse(environment, { userId: member.user.id, role: member.role }),
  );

  return (
    <Note icon={TriangleAlert} title="Deploy em ambiente reservado">
      <p>{RESERVED_DEPLOY_NOTICE}</p>
      {mayAnswer && (
        <div className="mt-3 flex flex-wrap gap-3">
          <UseButton environment={environment} onChanged={onChanged} className="max-md:basis-full">
            Está em uso
          </UseButton>
          <DismissButton environment={environment} onChanged={onChanged} />
        </div>
      )}
    </Note>
  );
}

// "Foi engano" é um clique, sem confirmação: nada é apagado, e um deploy novo traz o aviso de volta.
function DismissButton({ environment, onChanged }: ReservedDeployNoteProps) {
  // O deploy já respondido. Uma referência, e não a situação da mutação: vale já no segundo
  // clique, antes de a tela mudar. Guardar qual deploy deixa o botão valer se chegar um novo.
  const answered = useRef<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const dismiss = useDismissDeployNotice(environment, { onChanged });

  return (
    <>
      <Button
        variant="ghost"
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={dismiss.isPending}
        onClick={() => {
          const { reservation, reservedDeployAt } = environment;
          if (!reservation || !reservedDeployAt || answered.current === reservedDeployAt) return;
          answered.current = reservedDeployAt;
          setFailure(null);
          // A reserva e o deploy que a pessoa viu: a API recusa se algo mudou desde então.
          dismiss.mutate(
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
        }}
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
}
