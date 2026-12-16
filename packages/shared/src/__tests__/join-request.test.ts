import { describe, expect, it } from 'vitest';
import {
  approveJoinRequestSchema,
  createJoinRequestSchema,
  joinRequestsSchema,
  receivedInvitesSchema,
  SEARCH_MIN,
  searchQuerySchema,
  teamSearchSchema,
  updateTeamSchema,
} from '../index';

describe('searchQuerySchema', () => {
  it('exige o mínimo de letras depois de tirar os espaços das pontas', () => {
    expect(SEARCH_MIN).toBe(3);
    expect(searchQuerySchema.parse({ q: '  acme ' })).toEqual({ q: 'acme' });
    expect(searchQuerySchema.safeParse({ q: 'ac' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: '  ac  ' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({}).success).toBe(false);
  });

  it('recusa texto longo demais e caractere que não aparece na tela', () => {
    expect(searchQuerySchema.safeParse({ q: 'a'.repeat(61) }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ac\u0000me' }).success).toBe(false);
  });
});

describe('createJoinRequestSchema', () => {
  it('pede a equipe pelo endereço', () => {
    expect(createJoinRequestSchema.parse({ slug: 'vega' })).toEqual({ slug: 'vega' });
    expect(createJoinRequestSchema.safeParse({ slug: 'Vega!' }).success).toBe(false);
    expect(createJoinRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('approveJoinRequestSchema', () => {
  it('o admin escolhe admin ou member', () => {
    expect(approveJoinRequestSchema.parse({ role: 'member' })).toEqual({ role: 'member' });
    expect(approveJoinRequestSchema.safeParse({ role: 'owner' }).success).toBe(false);
    expect(approveJoinRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('updateTeamSchema', () => {
  it('aceita só um booleano', () => {
    expect(updateTeamSchema.parse({ discoverable: true })).toEqual({ discoverable: true });
    expect(updateTeamSchema.safeParse({ discoverable: 'sim' }).success).toBe(false);
    expect(updateTeamSchema.safeParse({}).success).toBe(false);
  });
});

describe('respostas', () => {
  it('a busca devolve só nome e endereço', () => {
    const parsed = teamSearchSchema.parse([{ name: 'Vega', slug: 'vega', id: 'x', secret: 1 }]);
    expect(parsed).toEqual([{ name: 'Vega', slug: 'vega' }]);
  });

  it('o convite recebido mostra a equipe, quem convidou e o papel', () => {
    const invite = {
      id: 'i1',
      team: { name: 'Acme', slug: 'acme' },
      invitedBy: { name: 'Pessoa Acme', email: 'dono@acme.example' },
      role: 'member',
      createdAt: '2026-12-15T12:00:00.000Z',
    };
    expect(receivedInvitesSchema.parse([invite])).toEqual([invite]);
    expect(receivedInvitesSchema.safeParse([{ ...invite, invitedBy: undefined }]).success).toBe(
      false,
    );
  });

  it('o pedido, para o admin, traz nome, e-mail e foto de quem pediu', () => {
    const request = {
      id: 'r1',
      user: { name: 'Visita Lyra', email: 'visita@lyra.example', avatarUrl: null },
      createdAt: '2026-12-15T12:00:00.000Z',
    };
    expect(joinRequestsSchema.parse([request])).toEqual([request]);
  });
});
