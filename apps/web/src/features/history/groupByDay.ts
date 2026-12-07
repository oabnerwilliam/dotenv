import type { EventView } from '@env/shared';

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// "quarta, 25 nov"; com o ano quando não é o de hoje ("segunda, 29 dez 2025").
function dayLabel(date: Date, now: Date): string {
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
}

function groupLabel(date: Date, now: Date): string {
  const label = dayLabel(date, now);
  if (dayKey(date) === dayKey(now)) return `Hoje · ${label}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return `Ontem · ${label}`;
  return capitalize(label);
}

/**
 * Agrupa por dia no fuso do navegador, na ordem recebida (do mais recente para o mais antigo).
 * Eventos do mesmo dia que chegam em páginas diferentes caem no mesmo grupo.
 */
export function groupByDay(items: EventView[], now: Date): { label: string; items: EventView[] }[] {
  const groups: { key: string; label: string; items: EventView[] }[] = [];
  for (const item of items) {
    const date = new Date(item.occurredAt);
    const key = dayKey(date);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label: groupLabel(date, now), items: [item] });
  }
  return groups.map(({ label, items: events }) => ({ label, items: events }));
}
