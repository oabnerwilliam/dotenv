import type { EnvironmentView, TicketNotice } from '@env/shared';
import type { ReactNode } from 'react';

export type Consistency = NonNullable<EnvironmentView['consistency']>;

export type ConsistencyLabelProps = {
  consistency: Consistency;
  /** Nomeia todos os divergentes (modal). No card, a partir de três só o primeiro aparece. */
  full?: boolean;
};

export type DivergenceNoteProps = {
  environment: EnvironmentView;
  /** Nomeia todos os divergentes (modal). No card, a partir de quatro entram três. */
  full?: boolean;
  className?: string;
};

export type SentenceProps = {
  items: ReactNode[];
  /** O que vem antes do último item. */
  last?: string;
  /** O que vem antes dos demais. */
  separator?: string;
};

export type DataTextProps = { value: string };

export type NameListProps = { list: string[]; max: number };

export type TicketNoticeLineProps = { notice: TicketNotice; className?: string };

export type TicketNoticeTextProps = {
  notice: TicketNotice;
  /** O ticket do ambiente, como foi gravado (`other`). */
  ticketKey: string | null;
};
