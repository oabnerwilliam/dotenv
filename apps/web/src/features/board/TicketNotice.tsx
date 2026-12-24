// O aviso de ticket das branches (fase 2, história 19), no card e no modal. A conta vem pronta da
// API (`avisoDeTicket`): `other` quando algum serviço está numa branch de outro ticket, `several`
// quando o ambiente está sem ticket e os serviços estão em tickets diferentes (por isso o deploy
// não o preencheu). Aqui só se escolhem as palavras.
import type { TicketNotice } from '@env/shared';
import { Fragment, type ReactNode } from 'react';

/** Junta como se fala: "a", "a e b", "a, b e c". */
function sentence(items: ReactNode[], last = ' e ', separator = ', ') {
  return items.map((item, index) => (
    <Fragment key={index}>
      {index > 0 && (index === items.length - 1 ? last : separator)}
      {item}
    </Fragment>
  ));
}

/** Chave de ticket ou nome de serviço: dado em mono, como foi gravado. */
const data = (value: string) => <span className="font-mono">{value}</span>;

/** Título do aviso no modal. */
export const TICKET_NOTICE_TITLE: Record<TicketNotice['kind'], string> = {
  other: 'Deploy em outro ticket',
  several: 'Ticket não preenchido',
};

type LineProps = { notice: TicketNotice; className?: string };

/** A linha curta do card: só as chaves, até duas; com mais, a primeira e "mais n". */
export function TicketNoticeLine({ notice, className }: LineProps) {
  const keys = notice.tickets.map(({ key }) => key);
  const services = notice.tickets.reduce((total, ticket) => total + ticket.services.length, 0);
  const shown = keys.length > 2 ? [data(keys[0]!), `mais ${keys.length - 1}`] : keys.map(data);
  const lead =
    notice.kind === 'several'
      ? 'Serviços em tickets diferentes'
      : `${services === 1 ? 'Serviço' : 'Serviços'} em ${keys.length === 1 ? 'outro ticket' : 'outros tickets'}`;
  return (
    <p className={className}>
      {lead}: {sentence(shown)}.
    </p>
  );
}

type TextProps = {
  notice: TicketNotice;
  /** O ticket do ambiente, como foi gravado (`other`). */
  ticketKey: string | null;
};

/** O texto completo do modal: cada ticket com os serviços que estão nele. */
export function TicketNoticeText({ notice, ticketKey }: TextProps) {
  // "ui e server em PAY-88; batch em PAY-91"
  const groups = sentence(
    notice.tickets.map(({ key, services }) => (
      <>
        {sentence(services.map(data))} em {data(key)}
      </>
    )),
    '; ',
    '; ',
  );
  return notice.kind === 'other' ? (
    <p>
      Fora do ticket do ambiente ({data(ticketKey ?? '')}): {groups}. Para trocar o ticket, clique
      nele em “Ligado a”.
    </p>
  ) : (
    <p>Os serviços estão em tickets diferentes: {groups}. Escolha o ticket em “Ligado a”.</p>
  );
}
