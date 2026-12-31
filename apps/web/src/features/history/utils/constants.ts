import { EVENT_TYPE_LABEL, eventTypeSchema } from '@env/shared';
import type { Periodo } from './types';

// `*` não é um slug válido, então nunca colide com o de um ambiente.
export const ALL = '*';

export const PERIODOS: readonly Periodo[] = ['7d', 'today', '30d'];

export const PERIODO_LABEL: Record<Periodo, string> = {
  today: 'Hoje',
  '7d': '7 dias',
  '30d': '30 dias',
};

export const DAYS_BACK: Record<Periodo, number> = { today: 0, '7d': 6, '30d': 29 };

export const TYPE_OPTIONS = [
  { value: ALL, label: 'Todos' },
  ...eventTypeSchema.options.map((type) => ({ value: type, label: EVENT_TYPE_LABEL[type] })),
];

export const PERIOD_OPTIONS = PERIODOS.map((value) => ({ value, label: PERIODO_LABEL[value] }));

// As mesmas colunas em todas as linhas: hora, ambiente, o que aconteceu e de onde veio.
export const ROW_GRID = 'grid grid-cols-[56px_128px_minmax(0,1fr)_84px] gap-3 px-4';

export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];
