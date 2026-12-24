import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, BOARD_VEGA, SERVICE_BATCH, SERVICE_UI } from '../../../../test/board';
import { toEditValues } from '../../editValues';
import { readField, sameValue, writeField } from '../editableFields';

describe('readField', () => {
  it('lê cada campo como o editor o mostra', () => {
    expect(readField(BOARD_HYDRA, { kind: 'dev' })).toBe('Caio F.');
    expect(readField(BOARD_HYDRA, { kind: 'qa' })).toBe('Marina T.');
    expect(readField(BOARD_HYDRA, { kind: 'usage' })).toBe('in_use');
    expect(readField(BOARD_HYDRA, { kind: 'ticketStatus' })).toBe('Em teste');
    expect(readField(BOARD_HYDRA, { kind: 'ticket' })).toEqual({
      key: 'AC-88',
      title: 'Pagamento recorrente',
      status: 'Em teste',
      linked: false,
    });
    expect(readField(BOARD_HYDRA, { kind: 'branch', serviceId: SERVICE_BATCH })).toBe('main');
    expect(readField(BOARD_HYDRA, { kind: 'deployedAt', serviceId: SERVICE_UI })).toBe(
      '2026-11-29T09:00:00.000Z',
    );
  });

  it('campo vazio é texto vazio, e data vazia é null', () => {
    const vega = { ...BOARD_VEGA, services: [] };
    expect(readField(vega, { kind: 'dev' })).toBe('');
    expect(readField(vega, { kind: 'branch', serviceId: SERVICE_UI })).toBe('');
    expect(readField(vega, { kind: 'deployedAt', serviceId: SERVICE_UI })).toBeNull();
  });
});

describe('writeField', () => {
  const values = toEditValues(BOARD_HYDRA);

  it('troca só o campo pedido', () => {
    expect(writeField(values, { kind: 'dev' }, 'Alex')).toEqual({ ...values, devName: 'Alex' });
    expect(writeField(values, { kind: 'qa' }, '')).toEqual({ ...values, qaName: '' });
    expect(writeField(values, { kind: 'usage' }, 'free')).toEqual({ ...values, usage: 'free' });
    expect(writeField(values, { kind: 'ticketStatus' }, 'Feito')).toEqual({
      ...values,
      ticket: { ...values.ticket, status: 'Feito' },
    });
  });

  it('a branch e a data mudam só no serviço pedido', () => {
    const next = writeField(values, { kind: 'branch', serviceId: SERVICE_BATCH }, 'feat/x');

    expect(next.services.map((service) => service.branch)).toEqual([
      'feat/AC-88-recorrencia',
      'feat/AC-88-recorrencia',
      'feat/x',
    ]);
    expect(next.services[2]!.deployedAt).toBe(values.services[2]!.deployedAt);
    expect(
      writeField(values, { kind: 'deployedAt', serviceId: SERVICE_UI }, null).services[0],
    ).toEqual({ ...values.services[0], deployedAt: null });
  });

  it('o ticket digitado mantém o status que está gravado agora', () => {
    const next = writeField(
      values,
      { kind: 'ticket' },
      { key: 'AC-90', title: 'Outro', status: 'Antigo', linked: false },
    );

    expect(next.ticket).toEqual({
      key: 'AC-90',
      title: 'Outro',
      status: 'Em teste',
      linked: false,
    });
  });

  it('o ticket escolhido na busca leva o status dele', () => {
    const chosen = { key: 'AC-90', title: 'Outro', status: 'Aberto', linked: true };

    expect(writeField(values, { kind: 'ticket' }, chosen).ticket).toEqual(chosen);
  });
});

describe('sameValue', () => {
  it('ignora espaços nas pontas, como a API', () => {
    expect(sameValue({ kind: 'dev' }, ' Caio ', 'Caio')).toBe(true);
    expect(sameValue({ kind: 'dev' }, 'Caio', 'caio')).toBe(false);
  });

  it('compara a data pelo instante', () => {
    const field = { kind: 'deployedAt', serviceId: SERVICE_UI } as const;
    expect(sameValue(field, '2026-11-29T09:00:00Z', '2026-11-29T09:00:00.000Z')).toBe(true);
    expect(sameValue(field, null, '2026-11-29T09:00:00.000Z')).toBe(false);
    expect(sameValue(field, null, null)).toBe(true);
  });

  it('no ticket vale a chave, o título e a ligação, e não o status', () => {
    const ticket = { key: 'AC-1', title: 'A', status: 'x', linked: true };
    expect(sameValue({ kind: 'ticket' }, ticket, { ...ticket, status: 'y' })).toBe(true);
    expect(sameValue({ kind: 'ticket' }, ticket, { ...ticket, linked: false })).toBe(false);
    expect(sameValue({ kind: 'ticket' }, ticket, { ...ticket, title: 'B' })).toBe(false);
  });
});
