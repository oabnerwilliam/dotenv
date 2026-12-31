import type { EventView } from '@env/shared';
import { DAYS_BACK, MONTHS, WEEKDAYS } from './constants';
import type { Periodo } from './types';

/** `09:03`, no fuso do navegador. */
export const time = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/**
 * Onde o período começa: a meia-noite local. "7 dias" e "30 dias" incluem o dia de hoje, então
 * começam 6 e 29 dias antes dele. Montada pelo calendário (e não somando horas), para o horário
 * de verão não deslocar a meia-noite.
 */
export const periodoFrom = (periodo: Periodo, now: Date): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_BACK[periodo]);

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// "quarta, 25 nov"; com o ano quando não é o de hoje ("segunda, 29 dez 2025").
const dayLabel = (date: Date, now: Date): string => {
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
};

const groupLabel = (date: Date, now: Date): string => {
  const label = dayLabel(date, now);
  if (dayKey(date) === dayKey(now)) return `Hoje · ${label}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return `Ontem · ${label}`;
  return capitalize(label);
};

/**
 * Agrupa por dia no fuso do navegador, na ordem recebida (do mais recente para o mais antigo).
 * Eventos do mesmo dia que chegam em páginas diferentes caem no mesmo grupo.
 */
export const groupByDay = (
  items: EventView[],
  now: Date,
): { label: string; items: EventView[] }[] => {
  const groups: { key: string; label: string; items: EventView[] }[] = [];
  for (const item of items) {
    const date = new Date(item.occurredAt);
    const key = dayKey(date);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label: groupLabel(date, now), items: [item] });
  }
  return groups.map(({ label, items: events }) => ({ label, items: events }));
};
