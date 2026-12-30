// O aviso de ticket das branches (fase 2, história 19), no card e no modal. A conta vem pronta da
// API (`avisoDeTicket`): `other` quando algum serviço está numa branch de outro ticket, `several`
// quando o ambiente está sem ticket e os serviços estão em tickets diferentes (por isso o deploy
// não o preencheu). Aqui só se escolhem as palavras.
import { DataText } from './DataText';
import { Sentence } from './Sentence';
import { ticketNoticeLead } from '../utils/functions';
import type { TicketNoticeLineProps } from '../utils/types';

/** A linha curta do card: só as chaves, até duas; com mais, a primeira e "mais n". */
export const TicketNoticeLine = ({ notice, className }: TicketNoticeLineProps) => {
  const keys = notice.tickets.map(({ key }) => <DataText value={key} />);
  const shown = keys.length > 2 ? [keys[0]!, `mais ${keys.length - 1}`] : keys;
  return (
    <p className={className}>
      {ticketNoticeLead(notice)}: <Sentence items={shown} />.
    </p>
  );
};
