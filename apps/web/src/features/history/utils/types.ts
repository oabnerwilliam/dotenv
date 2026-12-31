import type { Change, EventType, EventView } from '@env/shared';
import type { ReactNode } from 'react';
import type { useHistory } from '../hooks/useHistory';

export type Periodo = 'today' | '7d' | '30d';

export type HistoryFilters = {
  ambiente: string | null;
  tipo: string | null;
  periodo: Periodo;
};

export type FilterChanges = {
  ambiente?: string | null;
  tipo?: EventType | null;
  periodo?: Periodo;
};

export type HistoryFiltersProps = {
  ambiente: string | null;
  tipo: EventType | null;
  periodo: Periodo;
  onChange: (changes: FilterChanges) => void;
};

export type HistoryBodyProps = {
  history: ReturnType<typeof useHistory>;
  filtered: boolean;
  slug: string;
  onClear: () => void;
};

/** Os trechos destacados da frase de um evento. */
export type EmphasisProps = { children: ReactNode };

export type HistoryRowProps = { event: EventView };

export type EventTextProps = { event: EventView };

export type ChangeTextProps = { change: Change };

export type ChangeListProps = { changes: Change[] };
