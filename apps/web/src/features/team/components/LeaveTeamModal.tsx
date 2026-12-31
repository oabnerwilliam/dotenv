import { LogOut } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClass } from '../../../components/ui/buttonClass';
import { ConfirmModal, Facts, Question } from '../../../components/ui/ConfirmModal';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useLeaveTeamModal } from '../hooks/useLeaveTeamModal';
import type { LeaveTeamModalProps } from '../utils/types';

export const LeaveTeamModal = ({
  teamName,
  alone,
  sectionHeading,
  onClose,
}: LeaveTeamModalProps) => {
  const { close, leave, lastAdmin, run } = useLeaveTeamModal({ onClose });

  return (
    <ConfirmModal
      title={`Sair da ${TERMO_EQUIPE}`}
      action={{
        label: `Sair da ${TERMO_EQUIPE}`,
        variant: 'orange',
        icon: <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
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
};
