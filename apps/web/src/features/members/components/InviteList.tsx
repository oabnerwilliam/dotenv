import { X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import { formatDate } from '../../../lib/formatDate';
import { useInviteList } from '../hooks/useInviteList';
import type { InviteListProps } from '../utils/types';
import { Row } from './Row';

export const InviteList = ({ invites, headingRef, onCancel }: InviteListProps) => {
  const { rescue } = useInviteList({ headingRef });

  return (
    <Panel title="Convites pendentes" headingRef={headingRef} {...rescue}>
      {(headingId) =>
        invites.length === 0 ? (
          <p className="border-t border-line-subtle pt-4 text-sm text-fg-muted">
            Nenhum convite pendente.
          </p>
        ) : (
          <ul aria-labelledby={headingId} className="flex flex-col">
            {invites.map((invite) => (
              <Row
                key={invite.id}
                title={invite.email}
                detail={
                  <>
                    Convidado em{' '}
                    <time dateTime={invite.createdAt}>{formatDate(invite.createdAt)}</time>
                  </>
                }
                role={invite.role}
                actions={
                  onCancel && (
                    <Button
                      variant="orange"
                      size="sm"
                      aria-label={`Cancelar convite de ${invite.email}`}
                      className="flex-auto md:flex-none"
                      onClick={() => onCancel(invite)}
                    >
                      <X aria-hidden="true" size={16} strokeWidth={1.8} />
                      Cancelar convite
                    </Button>
                  )
                }
              />
            ))}
          </ul>
        )
      }
    </Panel>
  );
};
