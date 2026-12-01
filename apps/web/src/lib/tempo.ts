// Como as datas aparecem no app. "Agora" vem de fora, para o resultado não depender do relógio
// de quem chama nem dos testes.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Há quanto tempo algo aconteceu: "agora", "há 40 min", "há 1 hora", "há 2 dias". */
export function tempoRelativo(data: Date, agora: Date): string {
  // Sempre arredondado para baixo. Uma data no futuro (relógios diferentes) cai em "agora".
  const elapsed = agora.getTime() - data.getTime();
  if (elapsed < MINUTE) return 'agora';
  if (elapsed < HOUR) return `há ${Math.floor(elapsed / MINUTE)} min`;
  if (elapsed < DAY) return `há ${plural(Math.floor(elapsed / HOUR), 'hora')}`;
  return `há ${plural(Math.floor(elapsed / DAY), 'dia')}`;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** Dia e hora no fuso do navegador: "hoje, 09:03", "25/11, 09:03" ou "25/11/2025, 09:03". */
export function dataHora(data: Date, agora: Date): string {
  const time = `${twoDigits(data.getHours())}:${twoDigits(data.getMinutes())}`;
  if (data.toDateString() === agora.toDateString()) return `hoje, ${time}`;

  const day = `${twoDigits(data.getDate())}/${twoDigits(data.getMonth() + 1)}`;
  const year = data.getFullYear() === agora.getFullYear() ? '' : `/${data.getFullYear()}`;
  return `${day}${year}, ${time}`;
}

/** O instante (ISO em UTC) como o campo `datetime-local` o mostra: no fuso do navegador. */
export function toLocalInput(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const day = `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
  return `${day}T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

/** O texto do campo `datetime-local` (horário local) em ISO UTC; vazio ou inválido vira `null`. */
export function fromLocalInput(text: string): string | null {
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
