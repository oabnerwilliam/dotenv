import { Panel } from '../../../components/ui/Panel';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useMemberList } from '../hooks/useMemberList';
import type { MemberListProps } from '../utils/types';
import { MemberRow } from './MemberRow';

export const MemberList = ({ members, selfId, headingRef, actions }: MemberListProps) => {
  const { rescue } = useMemberList({ headingRef });

  return (
    <Panel title={`Pessoas na ${TERMO_EQUIPE}`} headingRef={headingRef} {...rescue}>
      {(headingId) => (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              self={member.userId === selfId}
              actions={actions}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
};
