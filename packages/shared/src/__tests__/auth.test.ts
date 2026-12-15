import { describe, expect, it } from 'vitest';
import { meSchema, normalizeEmail, roleSchema } from '../index';

const member = {
  state: 'member',
  user: { id: 'u1', name: 'Pessoa Acme', email: 'dono@acme.example', avatarUrl: null },
  team: { id: 't1', name: 'Acme', slug: 'acme', discoverable: false },
  role: 'admin',
  defaultProjectSlug: 'atlas',
};

describe('normalizeEmail', () => {
  it('normalizeEmail tira espaços e usa minúsculas', () => {
    expect(normalizeEmail('  Dono@Acme.EXAMPLE \n')).toBe('dono@acme.example');
  });
});

describe('roleSchema', () => {
  it('aceita admin e member e recusa outro papel', () => {
    expect(roleSchema.options).toEqual(['admin', 'member']);
    expect(roleSchema.safeParse('owner').success).toBe(false);
  });
});

describe('meSchema', () => {
  it('meSchema aceita os três estados e recusa estado desconhecido', () => {
    const noTeam = {
      state: 'no_team',
      email: 'dono@acme.example',
      canCreateTeam: true,
      inviteCount: 0,
      joinRequest: null,
    };
    const unverified = { state: 'email_unverified', email: 'visita@acme.example' };

    expect(meSchema.parse(member)).toEqual(member);
    expect(meSchema.parse(noTeam)).toEqual(noTeam);
    expect(meSchema.parse({ ...noTeam, canCreateTeam: false })).toEqual({
      ...noTeam,
      canCreateTeam: false,
    });
    expect(meSchema.parse(unverified)).toEqual(unverified);
    expect(meSchema.safeParse({ ...noTeam, state: 'outro' }).success).toBe(false);
  });

  // Os estados da fase 1 deixaram de existir: um app antigo falando com uma API nova (ou o
  // contrário) deve falhar na validação, e não tratar a resposta como outra coisa.
  it('recusa os estados antigos e o "sem equipe" sem dizer se a pessoa pode criar', () => {
    expect(meSchema.safeParse({ state: 'needs_team', email: 'dono@acme.example' }).success).toBe(
      false,
    );
    expect(meSchema.safeParse({ state: 'not_invited', email: 'visita@acme.example' }).success).toBe(
      false,
    );
    expect(meSchema.safeParse({ state: 'no_team', email: 'dono@acme.example' }).success).toBe(
      false,
    );
  });

  it('o e-mail não verificado não carrega nenhuma das opções', () => {
    const parsed = meSchema.parse({
      state: 'email_unverified',
      email: 'visita@acme.example',
      canCreateTeam: true,
    });

    expect(parsed).toEqual({ state: 'email_unverified', email: 'visita@acme.example' });
  });

  it('o "sem equipe" traz o pedido pendente da pessoa e quantos convites ela tem', () => {
    const requested = {
      state: 'no_team',
      email: 'visita@acme.example',
      canCreateTeam: false,
      inviteCount: 2,
      joinRequest: {
        id: 'r1',
        team: { name: 'Vega', slug: 'vega' },
        createdAt: '2026-12-15T12:00:00.000Z',
      },
    };

    expect(meSchema.parse(requested)).toEqual(requested);
    expect(meSchema.safeParse({ ...requested, inviteCount: -1 }).success).toBe(false);
    expect(meSchema.safeParse({ ...requested, joinRequest: undefined }).success).toBe(false);
  });

  it('aceita membro com avatar e sem projeto ativo', () => {
    const withAvatar = {
      ...member,
      user: { ...member.user, avatarUrl: 'https://acme.example/avatar.png' },
      defaultProjectSlug: null,
    };

    expect(meSchema.parse(withAvatar)).toEqual(withAvatar);
  });

  it('recusa membro incompleto ou com papel desconhecido', () => {
    expect(meSchema.safeParse({ state: 'member', email: 'dono@acme.example' }).success).toBe(false);
    expect(meSchema.safeParse({ ...member, role: 'owner' }).success).toBe(false);
    expect(meSchema.safeParse({ ...member, defaultProjectSlug: undefined }).success).toBe(false);
  });
});
