import type { BoardRefresh, EnvironmentView, EnvStatus, TicketNotice } from '@env/shared';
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

/** Uma pessoa do card, com o papel dela no ambiente. */
export type Person = { role: 'Dev' | 'QA'; name: string };

export type EnvCardProps = {
  env: EnvironmentView;
  /** Os botões do card (histórias de ação). Ficam por cima do link que cobre o card. */
  actions?: ReactNode;
};

export type EnvCardFieldProps = { label: string; children: ReactNode };

export type EnvColumnProps = {
  status: EnvStatus;
  /** Quantos ambientes há nela; sem ele (carregando), um travessão. */
  count?: number;
  /** Com um token pressionado: `on` é a coluna escolhida e `off`, as outras. */
  highlight?: 'on' | 'off';
  /** Sem isto, a coluna não tem o botão "Novo". */
  onNew?: () => void;
  /** Com o projeto no limite de ambientes: o id do texto que explica por que "Novo" não abre. */
  newBlockedBy?: string;
  children: ReactNode;
};

export type StatusCommandProps = { slug: string };

export type EnvironmentNotFoundProps = { onDismiss: () => void };

export type BoardLoadingProps = { slug: string };

export type BoardEmptyProps = { name: string; slug: string };

export type StatusCount = { status: EnvStatus; count: number };

/** O que a linha de status precisa da consulta do board. */
export type StatusLineQuery = {
  isFetching: boolean;
  dataUpdatedAt: number;
  isError: boolean;
  refetch: (options: { cancelRefetch: boolean }) => Promise<{
    isError: boolean;
    dataUpdatedAt: number;
  }>;
};

export type StatusLineProps = {
  slug: string;
  counts: StatusCount[];
  highlighted: EnvStatus | null;
  onHighlight: (status: EnvStatus | null) => void;
  query: StatusLineQuery;
};

/** A atualização pedida pela pessoa: em andamento, ou o que ela devolveu. */
export type RequestedRefresh = {
  running: boolean;
  doneAt?: number;
  outcome?: BoardRefresh;
  error?: Error;
};

/** Uma coluna do board já montada: os ambientes dela e se o destaque está nela. */
export type BoardColumn = {
  status: EnvStatus;
  environments: EnvironmentView[];
  highlight: 'on' | 'off' | undefined;
};
