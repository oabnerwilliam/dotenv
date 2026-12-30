import { DataText } from './DataText';
import { Sentence } from './Sentence';
import type { TicketNoticeTextProps } from '../utils/types';

/** O texto completo do modal: cada ticket com os serviços que estão nele. */
export const TicketNoticeText = ({ notice, ticketKey }: TicketNoticeTextProps) => {
  // "ui e server em PAY-88; batch em PAY-91"
  const groups = (
    <Sentence
      last="; "
      separator="; "
      items={notice.tickets.map(({ key, services }) => (
        <>
          <Sentence
            items={services.map((name) => (
              <DataText value={name} />
            ))}
          />{' '}
          em <DataText value={key} />
        </>
      ))}
    />
  );
  return notice.kind === 'other' ? (
    <p>
      Fora do ticket do ambiente (<DataText value={ticketKey ?? ''} />
      ): {groups}. Para trocar o ticket, clique nele em “Ligado a”.
    </p>
  ) : (
    <p>Os serviços estão em tickets diferentes: {groups}. Escolha o ticket em “Ligado a”.</p>
  );
};
