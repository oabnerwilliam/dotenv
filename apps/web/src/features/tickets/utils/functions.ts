import { SEARCH_MIN } from './constants';
import type { TicketSearchState } from './types';

/** Em que pé está a busca do texto digitado. Curto demais, não há busca. */
export const searchStatus = ({
  typed,
  waiting,
  failed,
  answered,
}: {
  typed: string;
  waiting: boolean;
  failed: boolean;
  answered: boolean;
}): TicketSearchState['status'] => {
  if (typed.length < SEARCH_MIN) return 'idle';
  if (waiting) return 'loading';
  if (failed) return 'error';
  return answered ? 'ready' : 'idle';
};
