import { describe, expect, it } from 'vitest';
import { eventDataSchema, eventTypeSchema, originSchema } from '../index';

describe('eventos', () => {
  it('tem as origens e os tipos do histórico', () => {
    expect(originSchema.options).toEqual(['manual', 'code', 'tracker', 'pipeline']);
    expect(eventTypeSchema.options).toEqual([
      'environment_created',
      'environment_archived',
      'edited',
      'reserved',
      'released',
      'used',
      'expired',
      'blocked',
      'unblocked',
      'deploy_notice_dismissed',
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

describe('evento edited', () => {
  const changes = [
    { field: 'usage', from: 'free', to: 'in_use' },
    { field: 'branch', service: 'web', from: null, to: 'feat/atl-12' },
    { field: 'deployedAt', service: 'web', from: null, to: '2026-11-29T12:00:00.000Z' },
  ];

  it('aceita o evento edited com as mudanças', () => {
    expect(eventDataSchema.parse({ type: 'edited', changes, extra: 'x' })).toEqual({
      type: 'edited',
      changes,
    });
  });

  it('recusa campo e tipo desconhecidos', () => {
    const recusa = (data: object) => eventDataSchema.safeParse(data).success;

    expect(recusa({ type: 'edited', changes: [{ field: 'status', from: 'a', to: 'b' }] })).toBe(
      false,
    );
    expect(recusa({ type: 'edited' })).toBe(false);
    expect(recusa({ type: 'edited', changes: [{ field: 'dev', from: 1, to: null }] })).toBe(false);
  });
});
