import type { ReactNode, RefObject } from 'react';

/** Uma consulta que alimenta um painel: os dados, ou carregando, ou a falha sem dados. */
export type Summary<T> = {
  data: T | undefined;
  failedToLoad: boolean;
  isFetching: boolean;
  refetch: () => unknown;
};

export type SummaryPanelProps<T> = {
  title: string;
  /** O texto do carregando, para o leitor de tela. */
  loadingText: string;
  query: Summary<T>;
  link: { to: string; label: string };
  children: (data: T, headingId: string) => ReactNode;
};

export type LeaveTeamModalProps = {
  teamName: string;
  /** A pessoa é a única da equipe (ela fica vazia e oculta); `undefined`: a lista ainda não chegou. */
  alone: boolean | undefined;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};
