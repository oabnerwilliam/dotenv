import type { EventView } from '@env/shared';
import { describe, expect, it } from 'vitest';
import { groupByDay } from '../groupByDay';
import { periodoFrom } from '../periodo';

// O fuso dos testes é o de Brasília (UTC-3, sem horário de verão): 00:00 local = 03:00Z.
const event = (id: string, occurredAt: string) =>
  ({
    id,
    type: 'unblocked',
    data: { type: 'unblocked' },
    origin: 'manual',
    occurredAt,
    actor: { name: 'Sofia' },
    environment: { slug: 'atlas', name: 'Atlas', status: 'livre', archived: false },
  }) satisfies EventView;

// Quarta, 25 de novembro de 2026, 10:00 local.
const NOW = new Date('2026-11-25T13:00:00.000Z');

describe('groupByDay', () => {
  it('rotula hoje, ontem e os outros dias, na ordem recebida', () => {
    const groups = groupByDay(
      [
        event('a', '2026-11-25T18:00:00.000Z'),
        event('b', '2026-11-25T12:00:00.000Z'),
        event('c', '2026-11-24T20:00:00.000Z'),
        event('d', '2026-11-23T15:00:00.000Z'),
      ],
      NOW,
    );

    expect(groups.map((group) => [group.label, group.items.map((item) => item.id)])).toEqual([
      ['Hoje · quarta, 25 nov', ['a', 'b']],
      ['Ontem · terça, 24 nov', ['c']],
      ['Segunda, 23 nov', ['d']],
    ]);
  });

  it('a virada do dia é a meia-noite local, não a UTC', () => {
    const groups = groupByDay(
      [
        // 00:30 local de quarta (03:30Z) e 23:30 local de terça (02:30Z da quarta).
        event('a', '2026-11-25T03:30:00.000Z'),
        event('b', '2026-11-25T02:30:00.000Z'),
      ],
      NOW,
    );

    expect(groups.map((group) => group.label)).toEqual([
      'Hoje · quarta, 25 nov',
      'Ontem · terça, 24 nov',
    ]);
  });

  it('em janeiro, "ontem" é o 31 de dezembro do ano anterior', () => {
    const now = new Date('2027-01-01T15:00:00.000Z');

    const groups = groupByDay(
      [event('a', '2027-01-01T12:00:00.000Z'), event('b', '2027-01-01T02:00:00.000Z')],
      now,
    );

    expect(groups.map((group) => group.label)).toEqual([
      'Hoje · sexta, 1 jan',
      'Ontem · quinta, 31 dez 2026',
    ]);
  });

  it('o ano aparece quando não é o de hoje', () => {
    const [group] = groupByDay([event('a', '2025-12-29T15:00:00.000Z')], NOW);

    expect(group?.label).toBe('Segunda, 29 dez 2025');
  });

  it('sem eventos, sem grupos', () => {
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe('periodoFrom', () => {
  it('hoje começa na meia-noite local', () => {
    expect(periodoFrom('today', NOW).toISOString()).toBe('2026-11-25T03:00:00.000Z');
  });

  it('7 e 30 dias incluem hoje', () => {
    expect(periodoFrom('7d', NOW).toISOString()).toBe('2026-11-19T03:00:00.000Z');
    expect(periodoFrom('30d', NOW).toISOString()).toBe('2026-10-27T03:00:00.000Z');
  });

  it('atravessa a virada do ano', () => {
    const now = new Date('2027-01-03T15:00:00.000Z');

    expect(periodoFrom('7d', now).toISOString()).toBe('2026-12-28T03:00:00.000Z');
  });
});
