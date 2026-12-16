import { LogOut } from 'lucide-react';
import type { RefObject } from 'react';
import { Link } from 'react-router';
import { ConfirmModal, Facts, Question } from '../../components/ui/ConfirmModal';
import { buttonClass } from '../../components/ui/buttonClass';
import { useModalClose } from '../../components/ui/useModalClose';
import { ApiError } from '../../lib/api';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useLeaveTeam } from './useTeamMutations';

type LeaveTeamModalProps = {
  teamName: string;
  /** A pessoa é a única da equipe (ela fica vazia e oculta); `undefined`: a lista ainda não chegou. */
  alone: boolean | undefined;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function LeaveTeamModal({ teamName, alone, sectionHeading, onClose }: LeaveTeamModalProps) {
  const close = useModalClose(onClose);
  // Sair tira a pessoa desta tela: o guard de rota a leva à escolha de equipe.
  const leave = useLeaveTeam(() => close.succeed(true));
  // O único admin com mais gente na equipe não pode sair: a API recusa com `STATE_CHANGED`. Não
  // vale qualquer 409 (a trava da equipe não obtida no prazo também é 409, e aí é só tentar de novo).
  const lastAdmin = leave.error instanceof ApiError && leave.error.code === 'STATE_CHANGED';

  return (
    <ConfirmModal
      title={`Sair da ${TERMO_EQUIPE}`}
      action={{
        label: `Sair da ${TERMO_EQUIPE}`,
        variant: 'orange',
        icon: <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => leave.mutate(undefined, options),
      }}
      request={leave}
      sendingText="Saindo da equipe…"
      errorTitle="Não foi possível sair"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Sair da {TERMO_EQUIPE} <strong>{teamName}</strong>?
      </Question>
      {alone === undefined ? (
        // Sem saber quantas pessoas há, o texto não promete nada sobre a equipe ficar vazia.
        <Facts items={['Você perde o acesso a esta equipe, aos projetos e aos ambientes dela.']} />
      ) : alone ? (
        <Facts
          items={[
            'Você é a única pessoa da equipe. Ela fica vazia e oculta da busca, e os convites e pedidos pendentes são cancelados.',
            'Os dados ficam guardados, mas ninguém terá acesso a eles.',
          ]}
        />
      ) : (
        <Facts
          items={[
            'Você perde o acesso a esta equipe, aos projetos e aos ambientes dela.',
            'Para voltar, um admin precisa convidar você ou aprovar um pedido seu.',
          ]}
        />
      )}
      {lastAdmin && (
        // A API já explica o motivo na faixa de erro; aqui só o caminho para resolver.
        <Link
          to="/equipe/membros"
          className={buttonClass({ variant: 'ghost', size: 'sm', className: 'self-start' })}
        >
          Ir para Membros
        </Link>
      )}
    </ConfirmModal>
  );
}
