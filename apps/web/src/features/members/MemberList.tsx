import type { Member } from '@env/shared';
import { UserMinus } from 'lucide-react';
import type { RefObject } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { Panel } from '../../components/ui/Panel';
import { roleActionLabel } from './roles';
import { Row } from './Row';

type MemberListProps = {
  members: Member[];
  /** O `userId` de quem está olhando, para marcar a própria linha. */
  selfId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Só para admin: sem elas, a lista é só de leitura. */
  actions?: { onChangeRole: (member: Member) => void; onRemove: (member: Member) => void };
};

export function MemberList({ members, selfId, headingRef, actions }: MemberListProps) {
  const rescue = useRescueFocus(() => headingRef.current);

  return (
    <Panel title={`Pessoas na ${TERMO_EQUIPE}`} headingRef={headingRef} {...rescue}>
      {(headingId) => (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {members.map((member) => {
            // O nome acessível começa pelo texto do botão e diz de quem é a linha.
            const who = `${member.name} (${member.email})`;
            const roleAction = roleActionLabel(member.role);
            return (
              <Row
                key={member.id}
                // Sem foto: a lista não recebe endereços de imagem (história 04, D3).
                avatar={<Avatar name={member.name} />}
                title={
                  <>
                    {member.name}
                    {member.userId === selfId && (
                      <span className="font-normal text-fg-muted"> (você)</span>
                    )}
                  </>
                }
                detail={member.email}
                role={member.role}
                actions={
                  actions && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`${roleAction}: ${who}`}
                        className="flex-auto md:flex-none"
                        onClick={() => actions.onChangeRole(member)}
                      >
                        {roleAction}
                      </Button>
                      <Button
                        variant="orange"
                        size="sm"
                        aria-label={`Remover ${who}`}
                        className="flex-auto md:flex-none"
                        onClick={() => actions.onRemove(member)}
                      >
                        <UserMinus aria-hidden="true" size={16} strokeWidth={1.8} />
                        Remover
                      </Button>
                    </>
                  )
                }
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
