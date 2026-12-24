import { describe, expect, it } from 'vitest';
import { deployDuringReservation, dismissDeployNoticeSchema } from '../reserved-deploy';

const at = (hour: string) => `2026-12-23T${hour}:00.000Z`;
const RESERVED = new Date(at('10:00'));
const EXPIRES = new Date(at('18:00'));

const window = { reservedAt: RESERVED, dismissedAt: null, expiresAt: EXPIRES };
const service = (
  branch: string | null,
  hour = '11:00',
  origin: 'pipeline' | 'code' = 'pipeline',
) => ({
  baseBranch: 'main',
  detected: branch ? { branch, deployedAt: at(hour), origin } : null,
});

describe('deployDuringReservation', () => {
  it('deploy de feature depois do início da reserva: devolve a data e a origem', () => {
    expect(deployDuringReservation([service('feat/a', '11:00', 'code')], window)).toEqual({
      deployedAt: at('11:00'),
      origin: 'code',
    });
  });

  it.each([
    ['antes da reserva', '09:59'],
    ['no mesmo instante em que ela começou', '10:00'],
    ['no vencimento', '18:00'],
    ['depois do vencimento', '18:01'],
  ])('deploy %s: nada', (_, hour) => {
    expect(deployDuringReservation([service('feat/a', hour)], window)).toBeNull();
  });

  it('reserva "até liberar" não tem limite no fim', () => {
    expect(
      deployDuringReservation([service('feat/a', '23:00')], { ...window, expiresAt: null }),
    ).not.toBeNull();
  });

  it('a branch base do serviço não conta', () => {
    expect(deployDuringReservation([service('main')], window)).toBeNull();
  });

  it('feature num serviço e base em outro: vale o da feature', () => {
    expect(
      deployDuringReservation([service('feat/a', '11:00'), service('main', '12:00')], window),
    ).toMatchObject({ deployedAt: at('11:00') });
  });

  it('dois de feature: o mais novo', () => {
    expect(
      deployDuringReservation([service('feat/a', '13:00'), service('feat/b', '12:00')], window),
    ).toMatchObject({ deployedAt: at('13:00') });
  });

  it('dispensado: some o deploy visto e os anteriores; um mais novo volta', () => {
    const dismissed = { ...window, dismissedAt: new Date(at('11:00')) };

    expect(deployDuringReservation([service('feat/a', '11:00')], dismissed)).toBeNull();
    expect(deployDuringReservation([service('feat/a', '10:30')], dismissed)).toBeNull();
    expect(deployDuringReservation([service('feat/a', '11:01')], dismissed)).toMatchObject({
      deployedAt: at('11:01'),
    });
  });

  it('sem deploy detectado: nada', () => {
    expect(deployDuringReservation([service(null)], window)).toBeNull();
    expect(deployDuringReservation([], window)).toBeNull();
  });
});

describe('dismissDeployNoticeSchema', () => {
  it('pede a reserva e a hora do deploy que a pessoa viu', () => {
    const body = { expectedReservationId: crypto.randomUUID(), deployAt: at('11:00') };

    expect(dismissDeployNoticeSchema.parse(body)).toEqual(body);
    expect(dismissDeployNoticeSchema.safeParse({ ...body, deployAt: 'ontem' }).success).toBe(false);
    expect(
      dismissDeployNoticeSchema.safeParse({ ...body, expectedReservationId: null }).success,
    ).toBe(false);
  });
});
