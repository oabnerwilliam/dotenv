import type { PendingInvite } from '@env/shared';
import type { Ref } from 'react';
import { Panel } from './Panel';
import { Row } from './Row';

// Dia, mês e ano no fuso do navegador.
const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

type InviteListProps = {
  invites: PendingInvite[];
  headingRef: Ref<HTMLHeadingElement>;
};

export function InviteList({ invites, headingRef }: InviteListProps) {
  return (
    <Panel title="Convites pendentes" headingRef={headingRef}>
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
              />
            ))}
          </ul>
        )
      }
    </Panel>
  );
}
