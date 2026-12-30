import { BLOCK_REASON_LABEL } from '@env/shared';
import { linkedTo } from '../utils/functions';
import type { OnlyEnvironmentProps } from '../utils/types';
import { EnvSection } from './EnvSection';
import { LinkedBranch } from './LinkedBranch';
import { LinkedRow } from './LinkedRow';
import { LinkedTicket } from './LinkedTicket';
import { LinkedTicketStatus } from './LinkedTicketStatus';

export const LinkedSection = ({ environment }: OnlyEnvironmentProps) => {
  const { ticket, reservation, block } = environment;
  const { reference, ticketOrigin, hasTicket, tracked } = linkedTo(environment);

  return (
    <EnvSection title="Ligado a">
      {/* Abaixo de 768px, o rótulo fica acima do valor. */}
      <dl className="grid grid-cols-1 items-baseline gap-x-2 gap-y-1 md:grid-cols-[140px_minmax(0,1fr)]">
        <LinkedRow label="Ticket" origin={hasTicket ? ticketOrigin : null}>
          <LinkedTicket environment={environment} />
        </LinkedRow>
        <LinkedRow
          label="Status do ticket"
          origin={ticket?.status ? ticketOrigin : null}
          note={tracked ? 'Vem do gerenciador de tarefas.' : undefined}
        >
          <LinkedTicketStatus environment={environment} />
        </LinkedRow>
        <LinkedRow label="Branch" origin={reference?.branch ? reference.origin : null}>
          <LinkedBranch environment={environment} />
        </LinkedRow>
        {/*
          Quem reservou ou bloqueou, e as datas, ficam em "Detalhes". Reserva e bloqueio só são
          feitos por pessoas, aqui no app.
        */}
        {reservation?.note && (
          <LinkedRow label="Nota da reserva" origin="manual">
            {reservation.note}
          </LinkedRow>
        )}
        {block && (
          <LinkedRow label="Motivo" origin="manual">
            {BLOCK_REASON_LABEL[block.reason]}
          </LinkedRow>
        )}
      </dl>
    </EnvSection>
  );
};
