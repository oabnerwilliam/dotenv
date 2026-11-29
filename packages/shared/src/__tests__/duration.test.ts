import { describe, expect, it } from 'vitest';
import { DURATION_LABEL, durationSchema } from '../index';

describe('prazos', () => {
  it('todo prazo tem rótulo', () => {
    // Os valores do enum `DefaultDuration` do banco.
    expect(durationSchema.options).toEqual(['H4', 'D1', 'D3', 'UNTIL_RELEASED']);
    expect(DURATION_LABEL).toEqual({
      H4: '4 horas',
      D1: '24 horas',
      D3: '3 dias',
      UNTIL_RELEASED: 'Até liberar',
    });
  });
});
