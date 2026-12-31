import { LogOut } from 'lucide-react';
import { useRef, useState } from 'react';
import { Panel } from '../../components/ui/Panel';
import { Button } from '../../components/ui/Button';
import { useMember } from '../../lib/auth';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useMembers } from '../members/hooks/useMembers';
import { LeaveTeamModal } from './LeaveTeamModal';

/** "Sair da equipe": a própria pessoa deixa a equipe. O modal confirma e explica o que muda. */
export function LeaveTeamPanel() {
  const member = useMember();
  const members = useMembers();
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  if (!member) return null;

  return (
    <Panel title={`Sair da ${TERMO_EQUIPE}`} headingRef={heading}>
      {() => (
        <>
          <p className="text-sm leading-normal text-fg-soft">
            Você perde o acesso a esta {TERMO_EQUIPE} e pode entrar em outra ou criar a sua. Suas
            reservas e bloqueios continuam no histórico.
          </p>
          <Button variant="orange" size="sm" className="self-start" onClick={() => setOpen(true)}>
            <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />
            Sair da {TERMO_EQUIPE}
          </Button>
          {open && (
            <LeaveTeamModal
              teamName={member.team.name}
              alone={members.data ? members.data.members.length === 1 : undefined}
              sectionHeading={heading}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Panel>
  );
}
