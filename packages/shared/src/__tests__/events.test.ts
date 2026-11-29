import { describe, expect, it } from 'vitest';
import { eventDataSchema, eventTypeSchema, originSchema } from '../index';

describe('eventos', () => {
  it('tem as origens e os tipos do histórico', () => {
    expect(originSchema.options).toEqual(['manual', 'github', 'jira']);
    expect(eventTypeSchema.options).toEqual([
      'environment_created',
      'environment_archived',
      'edited',
      'reserved',
      'released',
      'expired',
      'blocked',
      'unblocked',
    ]);
  });

  it.each(['environment_created', 'environment_archived'])('eventDataSchema aceita %s', (type) => {
    expect(eventDataSchema.parse({ type, extra: 'x' })).toEqual({ type });
  });

  // Os outros tipos ganham o formato dos dados na história que passar a gravá-los.
  it.each(['qualquer', 'reserved', undefined])(
    'eventDataSchema recusa tipo desconhecido: %s',
    (type) => {
      expect(eventDataSchema.safeParse({ type }).success).toBe(false);
    },
  );
});
