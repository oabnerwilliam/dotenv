import { BLOCK_REASON_LABEL, type EnvironmentView, type Origin } from '@env/shared';
import { GitBranch } from 'lucide-react';
import type { ReactNode } from 'react';
import { Field } from '../../components/ui/Field';
import { NotInformed } from '../../components/ui/NotInformed';
import { EnvSection } from './EnvSection';
import { readField, type TicketValue } from './inline/editableFields';
import { InlineField } from './inline/InlineField';
import { TicketEditor } from './inline/TicketEditor';
import { OriginTag } from './OriginTag';

/** Uma linha de "Ligado a". Sem `value`, o dado não foi informado; sem `origin`, não há dado. */
type Row = { label: string; value: ReactNode; origin: Origin | null; note?: string };

const describeTicket = ({ title, key }: TicketValue) => [title, key].filter(Boolean).join(' · ');

function rows(environment: EnvironmentView): Row[] {
  const { ticket, services, mainServiceId, reservation, block } = environment;
  const reference = services.find(({ serviceId }) => serviceId === mainServiceId);
  const ticketOrigin = ticket?.origin ?? 'manual';
  // Reserva e bloqueio só são feitos por pessoas, aqui no app.
  const manual = (label: string, value: ReactNode): Row => ({ label, value, origin: 'manual' });

  const ticketKey = { kind: 'ticket' } as const;
  const statusKey = { kind: 'ticketStatus' } as const;
  const hasTicket = Boolean(ticket?.key || ticket?.title);
  // Ligado ao gerenciador, o status vem de lá.
  const tracked = ticket?.origin === 'tracker' && Boolean(ticket.key);
  const status = ticket?.status && <span className="font-mono">{ticket.status}</span>;

  const list: Row[] = [
    {
      label: 'Ticket',
      value: (
        <InlineField<TicketValue>
          key={environment.id}
          field={ticketKey}
          label="ticket"
          value={readField(environment, ticketKey) as TicketValue}
          describe={describeTicket}
          display={
            hasTicket ? (
              <span>
                {ticket!.title && <span className="font-mono font-bold">{ticket!.title}</span>}
                {ticket!.key && (
                  <span className="text-fg-soft">
                    {ticket!.title ? ' · ' : ''}
                    <span className="font-mono">{ticket!.key}</span>
                  </span>
                )}
              </span>
            ) : null
          }
          emptyLabel="Adicionar ticket"
          editor={(props) => <TicketEditor {...props} />}
        />
      ),
      origin: hasTicket ? ticketOrigin : null,
    },
    {
      label: 'Status do ticket',
      value: tracked ? (
        status || <NotInformed />
      ) : (
        <InlineField<string>
          key={environment.id}
          field={statusKey}
          label="status do ticket"
          value={readField(environment, statusKey) as string}
          describe={(value) => value}
          display={status || null}
          emptyLabel="Adicionar status"
          emptyContext="do ticket"
          editor={({ draft, setDraft, sending, invalid, describedBy }) => (
            <Field
              label="Status do ticket"
              hideLabel
              mono
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              readOnly={sending}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
            />
          )}
        />
      ),
      origin: ticket?.status ? ticketOrigin : null,
      note: tracked ? 'Vem do gerenciador de tarefas.' : undefined,
    },
    {
      label: 'Branch',
      value: reference?.branch ? (
        <span className="flex min-w-0 items-center gap-1.5 text-fg-soft">
          <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
          <span className="min-w-0 font-mono text-[13px] wrap-anywhere">{reference.branch}</span>
        </span>
      ) : (
        <NotInformed />
      ),
      origin: reference?.branch ? reference.origin : null,
    },
  ];

  // Quem reservou ou bloqueou, e as datas, ficam em "Detalhes".
  if (reservation?.note) list.push(manual('Nota da reserva', reservation.note));
  if (block) list.push(manual('Motivo', BLOCK_REASON_LABEL[block.reason]));
  return list;
}

export function LinkedSection({ environment }: { environment: EnvironmentView }) {
  return (
    <EnvSection title="Ligado a">
      {/* Abaixo de 768px, o rótulo fica acima do valor. */}
      <dl className="grid grid-cols-1 items-baseline gap-x-2 gap-y-1 md:grid-cols-[140px_minmax(0,1fr)]">
        {rows(environment).map(({ label, value, origin, note }) => (
          // `contents`: o par entra direto na grade do `dl`.
          <div key={label} className="group contents">
            <dt className="text-[13px] text-fg-muted">{label}:</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[15px] wrap-anywhere max-md:mb-3 max-md:group-last:mb-0 md:min-h-11">
              {value}
              {origin && (
                <>
                  {' '}
                  {/* A origem é do valor gravado: some enquanto se escreve outro. */}
                  <span className="[[data-inline-editor]~&]:hidden">
                    <OriginTag origin={origin} />
                  </span>
                </>
              )}
              {note && <span className="w-full text-[12.5px] text-fg-muted">{note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </EnvSection>
  );
}
