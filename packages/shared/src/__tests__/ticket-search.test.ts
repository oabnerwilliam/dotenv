import { describe, expect, it } from 'vitest';
import {
  editEnvironmentSchema,
  reserveSchema,
  TICKET_SEARCH_MAX,
  ticketSearchQuerySchema,
  ticketSearchSchema,
} from '../index';

describe('ticketSearchQuerySchema', () => {
  it('apara o texto', () => {
    expect(ticketSearchQuerySchema.parse({ q: '  AC-12 ' })).toEqual({ q: 'AC-12' });
  });

  it.each(['', ' a ', 'x'])('recusa texto com menos de 2 caracteres: %j', (q) => {
    expect(ticketSearchQuerySchema.safeParse({ q }).success).toBe(false);
  });

  it('recusa texto longo demais', () => {
    expect(ticketSearchQuerySchema.safeParse({ q: 'a'.repeat(101) }).success).toBe(false);
    expect(ticketSearchQuerySchema.safeParse({ q: 'a'.repeat(100) }).success).toBe(true);
  });

  it('recusa caracteres de controle', () => {
    expect(ticketSearchQuerySchema.safeParse({ q: 'ab\u0000' }).success).toBe(false);
  });
});

describe('ticketSearchSchema', () => {
  it('aceita a resposta e descarta campos a mais', () => {
    const parsed = ticketSearchSchema.parse({
      available: true,
      tickets: [
        { key: 'AC-1', title: 'Corrigir', status: 'Em teste', url: 'https://x', extra: 1 },
      ],
    });
    expect(parsed.tickets[0]).toEqual({
      key: 'AC-1',
      title: 'Corrigir',
      status: 'Em teste',
      url: 'https://x',
    });
  });

  it(`aceita no máximo ${TICKET_SEARCH_MAX} tickets`, () => {
    const ticket = { key: 'AC-1', title: 't', status: 's', url: 'https://x' };
    const many = Array.from({ length: TICKET_SEARCH_MAX + 1 }, () => ticket);
    expect(ticketSearchSchema.safeParse({ available: true, tickets: many }).success).toBe(false);
  });
});

describe('ticket ligado', () => {
  it('reserva: ticketLinked é falso por padrão', () => {
    const parsed = reserveSchema.parse({
      duration: 'D1',
      ticketKey: null,
      ticketTitle: null,
      note: null,
    });
    expect(parsed.ticketLinked).toBe(false);
  });

  it('reserva: ticket ligado exige a chave', () => {
    const result = reserveSchema.safeParse({
      duration: 'D1',
      ticketKey: '',
      ticketTitle: null,
      note: null,
      ticketLinked: true,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['ticketKey']);
  });

  const edit = (ticket: Record<string, unknown>) => ({
    version: 0,
    usage: 'free',
    ticket: { key: null, title: null, status: null, ...ticket },
    devName: null,
    qaName: null,
    services: [],
  });

  it('edição: linked é falso por padrão', () => {
    expect(editEnvironmentSchema.parse(edit({})).ticket.linked).toBe(false);
  });

  it('edição: ticket ligado exige a chave', () => {
    const result = editEnvironmentSchema.safeParse(edit({ linked: true }));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['ticket', 'key']);
  });

  it('edição: ticket ligado com chave passa', () => {
    expect(editEnvironmentSchema.parse(edit({ key: 'AC-1', linked: true })).ticket).toEqual({
      key: 'AC-1',
      title: null,
      status: null,
      linked: true,
    });
  });
});
