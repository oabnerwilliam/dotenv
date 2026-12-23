import { BLOCK_REASON_LABEL, type Change, type EventView } from '@env/shared';
import type { ReactNode } from 'react';

const Mono = ({ children }: { children: ReactNode }) => (
  <span className="font-mono text-[.93em]">{children}</span>
);

const Verb = ({ children }: { children: ReactNode }) => <b>{children}</b>;

// Cada mudança de uma edição em poucas palavras. O nome do serviço só vem em `branch` e `deployedAt`.
function changeText({ field, service, to }: Change): ReactNode {
  switch (field) {
    case 'usage':
      return to === 'in_use' ? 'marcado em uso' : 'marcado como livre';
    case 'ticketKey':
      return to ? (
        <>
          ticket <Mono>{to}</Mono>
        </>
      ) : (
        'ticket removido'
      );
    case 'ticketTitle':
      return 'título do ticket';
    case 'ticketStatus':
      return 'status do ticket';
    case 'dev':
      return to ? `dev ${to}` : 'dev removido';
    case 'qa':
      return to ? `QA ${to}` : 'QA removido';
    case 'branch':
      return to ? (
        <>
          branch de <Mono>{service}</Mono>: <Mono>{to}</Mono>
        </>
      ) : (
        <>
          branch de <Mono>{service}</Mono> removida
        </>
      );
    case 'deployedAt':
      return (
        <>
          data do deploy de <Mono>{service}</Mono>
        </>
      );
  }
}

// "a · b · c", sem separador antes do primeiro.
function joined(parts: ReactNode[]): ReactNode {
  return parts.map((part, index) => (
    // A lista é fixa dentro de um render: a posição é a identidade.
    <span key={index}>
      {index > 0 && ' · '}
      {part}
    </span>
  ));
}

/**
 * A frase do evento: o verbo em negrito; branches, tickets e serviços em mono. O texto digitado
 * pela pessoa (descrição, nota) vai como veio.
 */
export function eventText(event: EventView): ReactNode {
  const by = event.actor ? ` por ${event.actor.name}` : '';
  const { data } = event;

  switch (data.type) {
    case 'environment_created':
      return <Verb>Criado</Verb>;
    case 'environment_archived':
      return <Verb>Arquivado</Verb>;
    case 'edited':
      return (
        <>
          <Verb>Editado</Verb>
          {by}
          {data.changes.length > 0 && <> · {joined(data.changes.map(changeText))}</>}
        </>
      );
    case 'reserved':
      return (
        <>
          <Verb>Reservado</Verb>
          {by}
          {data.ticketKey && (
            <>
              {' · '}
              <Mono>{data.ticketKey}</Mono>
            </>
          )}
          {data.note && ` · ${data.note}`}
        </>
      );
    case 'released':
      return (
        <>
          <Verb>Liberado</Verb>
          {by}
          {` · ${data.kind === 'reservation' ? 'reserva' : 'uso'}`}
          {data.note && ` · ${data.note}`}
        </>
      );
    case 'used':
      return (
        <>
          <Verb>Marcado em uso</Verb>
          {by}
          {data.kind === 'reservation' && ' · reserva encerrada'}
          {data.ticketKey && (
            <>
              {' · '}
              <Mono>{data.ticketKey}</Mono>
            </>
          )}
        </>
      );
    case 'expired':
      return (
        <>
          <Verb>Reserva expirada</Verb>
          {` · era de ${data.reservedByName}`}
          {data.outcome === 'in_use' && ' · ambiente ficou em uso'}
          {data.ticketKey && (
            <>
              {' · '}
              <Mono>{data.ticketKey}</Mono>
            </>
          )}
        </>
      );
    case 'blocked':
      return (
        <>
          <Verb>Bloqueado</Verb>
          {by}
          {` · ${BLOCK_REASON_LABEL[data.reason]}: ${data.description}`}
        </>
      );
    case 'unblocked':
      return (
        <>
          <Verb>Desbloqueado</Verb>
          {by}
        </>
      );
    case 'deploy_notice_dismissed':
      return (
        <>
          <Verb>Aviso de deploy dispensado</Verb>
          {by}
        </>
      );
  }
}
