import { describe, expect, it } from 'vitest';
import { calcularStatus, envStatusSchema, STATUS_LABEL } from '../index';

const AGORA = new Date('2026-11-29T12:00:00.000Z');
const ANTES = new Date('2026-11-29T11:59:59.999Z');
const DEPOIS = new Date('2026-11-29T12:00:00.001Z');

describe('calcularStatus', () => {
  it('bloqueio vence reserva, que vence o uso', () => {
    const reservaAberta = { expiraEm: DEPOIS };

    expect(calcularStatus({ uso: 'uso', reservaAberta, bloqueioAberto: true }, AGORA)).toBe(
      'bloqueado',
    );
    expect(calcularStatus({ uso: 'uso', reservaAberta, bloqueioAberto: false }, AGORA)).toBe(
      'reservado',
    );
    expect(calcularStatus({ uso: 'uso', bloqueioAberto: false }, AGORA)).toBe('uso');
    expect(calcularStatus({ uso: 'livre', bloqueioAberto: false }, AGORA)).toBe('livre');
  });

  it.each([
    ['anterior', ANTES],
    ['igual', AGORA],
  ])('reserva com expiraEm igual ou anterior a agora é ignorada: %s', (_caso, expiraEm) => {
    const reservaAberta = { expiraEm };

    expect(calcularStatus({ uso: 'livre', reservaAberta, bloqueioAberto: false }, AGORA)).toBe(
      'livre',
    );
    expect(calcularStatus({ uso: 'uso', reservaAberta, bloqueioAberto: false }, AGORA)).toBe('uso');
  });

  it('expiraEm null vale', () => {
    const reservaAberta = { expiraEm: null };

    expect(calcularStatus({ uso: 'livre', reservaAberta, bloqueioAberto: false }, AGORA)).toBe(
      'reservado',
    );
  });
});

describe('status dos ambientes', () => {
  it('STATUS_LABEL cobre os quatro status', () => {
    expect(Object.keys(STATUS_LABEL)).toEqual(envStatusSchema.options);
    expect(STATUS_LABEL).toEqual({
      livre: 'Livre',
      reservado: 'Reservado',
      uso: 'Em uso',
      bloqueado: 'Bloqueado',
    });
  });

  it('envStatusSchema rejeita status desconhecido', () => {
    expect(envStatusSchema.safeParse('livre').success).toBe(true);
    expect(envStatusSchema.safeParse('ocupado').success).toBe(false);
    expect(envStatusSchema.safeParse('Livre').success).toBe(false);
  });
});
