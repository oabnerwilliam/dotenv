import { LogOut } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useLeaveTeamPanel } from '../hooks/useLeaveTeamPanel';
import { LeaveTeamModal } from './LeaveTeamModal';

/** "Sair da equipe": a própria pessoa deixa a equipe. O modal confirma e explica o que muda. */
export const LeaveTeamPanel = () => {
  const { member, open, heading, openModal, closeModal, alone } = useLeaveTeamPanel();
  if (!member) return null;

  return (
    <Panel title={`Sair da ${TERMO_EQUIPE}`} headingRef={heading}>
      {() => (
        <>
          <p className="text-sm leading-normal text-fg-soft">
            Você perde o acesso a esta {TERMO_EQUIPE} e pode entrar em outra ou criar a sua. Suas
            reservas e bloqueios continuam no histórico.
          </p>
          <Button variant="orange" size="sm" className="self-start" onClick={openModal}>
            <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />
            Sair da {TERMO_EQUIPE}
          </Button>
          {open && (
            <LeaveTeamModal
              teamName={member.team.name}
              alone={alone}
              sectionHeading={heading}
              onClose={closeModal}
            />
          )}
        </>
      )}
    </Panel>
  );
};
