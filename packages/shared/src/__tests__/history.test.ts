import { describe, expect, it } from 'vitest';
import { eventQuerySchema, HISTORY_PAGE_SIZE } from '../index';

describe('eventQuerySchema', () => {
  it('sem filtros: página de 50', () => {
    expect(eventQuerySchema.parse({})).toEqual({ limit: HISTORY_PAGE_SIZE });
  });

  it('o limite chega como texto na query string', () => {
    expect(eventQuerySchema.parse({ limit: '20' }).limit).toBe(20);
  });

  it.each([{ limit: '0' }, { limit: '101' }, { limit: '1.5' }, { type: 'x' }, { from: 'ontem' }])(
    'recusa %j',
    (query) => {
      expect(eventQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});
