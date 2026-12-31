import type { TrackerTicket } from '@env/shared';

export type TicketSearchState = {
  /** O projeto tem conexão de tarefas e a plataforma dela busca tickets. */
  searchable: boolean;
  /** O texto que a lista mostra (já com a espera). */
  query: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  tickets: TrackerTicket[];
};

export type SearchStatusInput = {
  typed: string;
  /** A busca do texto digitado ainda não terminou. */
  waiting: boolean;
  failed: boolean;
  answered: boolean;
};
