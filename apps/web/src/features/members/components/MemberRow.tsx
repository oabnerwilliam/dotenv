import { UserMinus } from 'lucide-react';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { roleActionLabel } from '../utils/functions';
import type { MemberRowProps } from '../utils/types';
import { Row } from './Row';

export const MemberRow = ({ member, self, actions }: MemberRowProps) => {
  // O nome acessível começa pelo texto do botão e diz de quem é a linha.
  const who = `${member.name} (${member.email})`;
  const roleAction = roleActionLabel(member.role);

  return (
    <Row
      // Sem foto: a lista não recebe endereços de imagem (história 04, D3).
      avatar={<Avatar name={member.name} />}
      title={
        <>
          {member.name}
          {self && <span className="font-normal text-fg-muted"> (você)</span>}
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
};
