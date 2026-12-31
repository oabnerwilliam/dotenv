import { BLOCK_REASON_LABEL } from '@env/shared';
import type { ReactNode } from 'react';
import type { EventTextProps } from '../utils/types';
import { ChangeList } from './ChangeList';
import { Mono } from './Mono';
import { Verb } from './Verb';

/**
 * A frase do evento: o verbo em negrito; branches, tickets e serviços em mono. O texto digitado
 * pela pessoa (descrição, nota) vai como veio.
 */
export const EventText = ({ event }: EventTextProps): ReactNode => {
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
          {data.changes.length > 0 && (
            <>
              {' '}
              · <ChangeList changes={data.changes} />
            </>
          )}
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
};
