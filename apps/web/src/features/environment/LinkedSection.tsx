import { BLOCK_REASON_LABEL, type EnvironmentView, type Origin } from '@env/shared';
import { GitBranch } from 'lucide-react';
import type { ReactNode } from 'react';
import { NotInformed } from '../../components/ui/NotInformed';
import { dataHora } from '../../lib/tempo';
import { DrawerSection } from './DrawerSection';
import { OriginTag } from './OriginTag';

/** Uma linha de "Ligado a". Sem `value`, o dado não foi informado e não tem origem. */
type Row = { label: string; value: ReactNode; origin: Origin };

function rows(environment: EnvironmentView, now: Date): Row[] {
  const { ticket, services, mainServiceId, reservation, block } = environment;
  const reference = services.find(({ serviceId }) => serviceId === mainServiceId);
  const ticketOrigin = ticket?.origin ?? 'manual';
  const when = (date: string) => dataHora(new Date(date), now);
  // Reserva e bloqueio só são feitos por pessoas, aqui no app.
  const manual = (label: string, value: ReactNode): Row => ({ label, value, origin: 'manual' });

  const list: Row[] = [
    {
      label: 'Ticket',
      value: (ticket?.key || ticket?.title) && (
        <span>
          {ticket.title && <span className="font-mono font-bold">{ticket.title}</span>}
          {ticket.key && (
            <span className="text-fg-soft">
              {ticket.title ? ' · ' : ''}
              <span className="font-mono">{ticket.key}</span>
            </span>
          )}
        </span>
      ),
      origin: ticketOrigin,
    },
    {
      label: 'Status do ticket',
      value: ticket?.status && <span className="font-mono">{ticket.status}</span>,
      origin: ticketOrigin,
    },
    {
      label: 'Branch',
      value: reference?.branch && (
        <span className="flex min-w-0 items-center gap-1.5 text-fg-soft">
          <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
          <span className="min-w-0 font-mono text-[13px] wrap-anywhere">{reference.branch}</span>
        </span>
      ),
      origin: reference?.origin ?? 'manual',
    },
  ];

  if (reservation) {
    const until = reservation.expiresAt ? when(reservation.expiresAt) : 'liberar';
    list.push(manual('Reserva', `${reservation.by.name} · até ${until}`));
    if (reservation.note) list.push(manual('Nota da reserva', reservation.note));
  }
  if (block) {
    list.push(
      manual('Bloqueado por', block.by.name),
      manual('Motivo', BLOCK_REASON_LABEL[block.reason]),
      manual('Desde', when(block.createdAt)),
      manual('Previsão', block.forecast && when(block.forecast)),
    );
  }
  return list;
}

export function LinkedSection({ environment }: { environment: EnvironmentView }) {
  return (
    <DrawerSection title="Ligado a">
      {/* Abaixo de 768px, o rótulo fica acima do valor. */}
      <dl className="grid grid-cols-1 items-baseline gap-x-2 gap-y-1 md:grid-cols-[140px_minmax(0,1fr)] md:gap-y-4">
        {rows(environment, new Date()).map(({ label, value, origin }) => (
          // `contents`: o par entra direto na grade do `dl`.
          <div key={label} className="group contents">
            <dt className="text-[13px] text-fg-muted">{label}:</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[15px] wrap-anywhere max-md:mb-3 max-md:group-last:mb-0">
              {value ? (
                <>
                  {value} <OriginTag origin={origin} />
                </>
              ) : (
                <NotInformed />
              )}
            </dd>
          </div>
        ))}
      </dl>
    </DrawerSection>
  );
}
