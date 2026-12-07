export type Periodo = 'today' | '7d' | '30d';

export const PERIODOS: readonly Periodo[] = ['7d', 'today', '30d'];

export const PERIODO_LABEL: Record<Periodo, string> = {
  today: 'Hoje',
  '7d': '7 dias',
  '30d': '30 dias',
};

const DAYS_BACK: Record<Periodo, number> = { today: 0, '7d': 6, '30d': 29 };

/**
 * Onde o período começa: a meia-noite local. "7 dias" e "30 dias" incluem o dia de hoje, então
 * começam 6 e 29 dias antes dele. Montada pelo calendário (e não somando horas), para o horário
 * de verão não deslocar a meia-noite.
 */
export function periodoFrom(periodo: Periodo, now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_BACK[periodo]);
}
