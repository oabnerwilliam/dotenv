import { describe, expect, it } from 'vitest';
import {
  canRelease,
  type EnvironmentView,
  eventDataSchema,
  expiresAtFor,
  releaseSchema,
  reserveSchema,
} from '../index';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const ID = '11111111-1111-4111-8111-111111111111';

describe('expiresAtFor', () => {
  it.each([
    ['H4', '2026-12-07T16:00:00.000Z'],
    ['D1', '2026-12-08T12:00:00.000Z'],
    ['D3', '2026-12-10T12:00:00.000Z'],
  ] as const)('prazo %s vence em %s', (duration, expected) => {
    expect(expiresAtFor(duration, NOW)?.toISOString()).toBe(expected);
  });

  it('"até liberar" não vence', () => {
    expect(expiresAtFor('UNTIL_RELEASED', NOW)).toBeNull();
  });
});

describe('reserveSchema', () => {
  it('aceita o prazo e deixa ticket e nota vazios como null', () => {
    expect(
      reserveSchema.parse({ duration: 'D1', ticketKey: ' ', ticketTitle: null, note: '' }),
    ).toEqual({
      duration: 'D1',
      ticketKey: null,
      ticketTitle: null,
      ticketLinked: false,
      note: null,
    });
  });

  it('recusa prazo desconhecido e textos longos', () => {
    const base = { duration: 'D1', ticketKey: null, ticketTitle: null, note: null };
    expect(reserveSchema.safeParse({ ...base, duration: 'X' }).success).toBe(false);
    expect(reserveSchema.safeParse({ ...base, ticketKey: 'A'.repeat(41) }).success).toBe(false);
    expect(reserveSchema.safeParse({ ...base, ticketTitle: 'A'.repeat(201) }).success).toBe(false);
    expect(reserveSchema.safeParse({ ...base, note: 'A'.repeat(501) }).success).toBe(false);
  });
});

describe('releaseSchema', () => {
  it('aceita reserva ou uso manual (sem reserva) e exige a versão', () => {
    expect(
      releaseSchema.safeParse({ expectedReservationId: ID, version: 2, note: null }).success,
    ).toBe(true);
    expect(
      releaseSchema.safeParse({ expectedReservationId: null, version: 0, note: 'ok' }).success,
    ).toBe(true);
    expect(releaseSchema.safeParse({ expectedReservationId: null, note: null }).success).toBe(
      false,
    );
    expect(
      releaseSchema.safeParse({ expectedReservationId: 'x', version: 1, note: null }).success,
    ).toBe(false);
  });
});

function view(partial: Partial<EnvironmentView>): EnvironmentView {
  return { status: 'livre', reservation: null, ...partial } as EnvironmentView;
}

const reservation = {
  id: ID,
  by: { userId: 'u1', name: 'Ana', avatarUrl: null },
  expiresAt: null,
  note: null,
  createdAt: NOW.toISOString(),
};

describe('canRelease', () => {
  const ana = { userId: 'u1', role: 'member' as const };
  const bia = { userId: 'u2', role: 'member' as const };
  const admin = { userId: 'u3', role: 'admin' as const };

  it('reserva: quem reservou e o admin liberam; outro membro não', () => {
    const env = view({ status: 'reservado', reservation });
    expect(canRelease(env, ana)).toBe(true);
    expect(canRelease(env, admin)).toBe(true);
    expect(canRelease(env, bia)).toBe(false);
  });

  it('uso manual: qualquer membro libera', () => {
    expect(canRelease(view({ status: 'uso' }), bia)).toBe(true);
  });

  it('livre e bloqueado não têm o que liberar', () => {
    expect(canRelease(view({ status: 'livre' }), admin)).toBe(false);
    expect(canRelease(view({ status: 'bloqueado' }), admin)).toBe(false);
  });
});

describe('dados dos eventos de reserva', () => {
  it('reserved, released e expired têm cada um o seu formato', () => {
    expect(
      eventDataSchema.safeParse({
        type: 'reserved',
        expiresAt: null,
        ticketKey: 'ACME-1',
        note: null,
      }).success,
    ).toBe(true);
    expect(eventDataSchema.safeParse({ type: 'released', kind: 'usage', note: null }).success).toBe(
      true,
    );
    expect(eventDataSchema.safeParse({ type: 'released', kind: 'outro', note: null }).success).toBe(
      false,
    );
    expect(
      eventDataSchema.safeParse({ type: 'expired', reservedById: ID, reservedByName: 'Ana' })
        .success,
    ).toBe(true);
  });
});
