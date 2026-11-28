import type { Member } from '@env/shared';
import type { Ref } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { TERMO_EQUIPE } from '../../lib/termos';
import { Panel } from './Panel';
import { Row } from './Row';

type MemberListProps = {
  members: Member[];
  /** O `userId` de quem está olhando, para marcar a própria linha. */
  selfId: string;
  headingRef: Ref<HTMLHeadingElement>;
};

export function MemberList({ members, selfId, headingRef }: MemberListProps) {
  return (
    <Panel title={`Pessoas na ${TERMO_EQUIPE}`} headingRef={headingRef}>
      {(headingId) => (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {members.map((member) => (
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
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}
