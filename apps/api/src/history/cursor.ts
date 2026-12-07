import { z } from 'zod';

export interface HistoryPosition {
  occurredAt: Date;
  id: string;
}

/**
 * O cursor do histórico é opaco para quem consome: o horário e o id do último evento da página,
 * em base64url. A ordem (`occurredAt desc, id desc`) é total, então a próxima página começa logo
 * depois dele, sem repetir nem pular, mesmo com horários iguais e com eventos novos chegando.
 */
export function encodeCursor(position: HistoryPosition): string {
  return Buffer.from(`${position.occurredAt.toISOString()}|${position.id}`).toString('base64url');
}

/** O contrário de `encodeCursor`; `null` quando o texto não é um cursor. */
export function decodeCursor(cursor: string): HistoryPosition | null {
  const [at, id, ...rest] = Buffer.from(cursor, 'base64url').toString().split('|');
  if (rest.length > 0 || !at || !id) return null;
  if (!z.iso.datetime().safeParse(at).success || !z.uuid().safeParse(id).success) return null;
  return { occurredAt: new Date(at), id };
}
