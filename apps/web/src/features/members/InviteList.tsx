import type { PendingInvite } from '@env/shared';
import { X } from 'lucide-react';
import type { RefObject } from 'react';
import { Button } from '../../components/ui/Button';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { Panel } from '../../components/ui/Panel';
import { Row } from './Row';

// Dia, mês e ano no fuso do navegador.
const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

type InviteListProps = {
  invites: PendingInvite[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Só para admin. */
  onCancel?: (invite: PendingInvite) => void;
};

export function InviteList({ invites, headingRef, onCancel }: InviteListProps) {
  const rescue = useRescueFocus(() => headingRef.current);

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
                    <time dateTime={invite.createdAt}>
                      {DATE.format(new Date(invite.createdAt))}
                    </time>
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
}
