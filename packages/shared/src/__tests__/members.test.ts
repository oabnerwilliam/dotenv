import { describe, expect, it } from 'vitest';
import { inviteSchema, membersSchema, updateMemberSchema } from '../index';

const issuesOf = (result: {
  error?: { issues: { path: PropertyKey[]; message: string }[] } | undefined;
}) => result.error?.issues.map((issue) => [issue.path.join('.'), issue.message]);

describe('inviteSchema', () => {
  it('inviteSchema normaliza o e-mail antes de validar', () => {
    expect(inviteSchema.parse({ email: '  Ana@Acme.Example ', role: 'member' })).toEqual({
      email: 'ana@acme.example',
      role: 'member',
    });
  });

  it('inviteSchema recusa e-mail vazio, inválido e longo demais', () => {
    const issuesFor = (email: unknown) =>
      issuesOf(inviteSchema.safeParse({ email, role: 'member' }));
    // Domínio em blocos de até 63 caracteres, para o único problema ser o tamanho total.
    const emailOfLength = (length: number) => {
      const domain = `${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.example`;
      return `${'a'.repeat(length - domain.length - 1)}@${domain}`;
    };

    for (const email of [undefined, 42, '', '   ']) {
      expect(issuesFor(email), String(email)).toEqual([['email', 'Informe o e-mail.']]);
    }
    for (const email of ['ana', 'ana@', '@acme.example', 'ana souza@acme.example']) {
      expect(issuesFor(email), email).toEqual([['email', 'Informe um e-mail válido.']]);
    }
    expect(issuesFor(emailOfLength(254))).toBeUndefined();
    expect(issuesFor(emailOfLength(255))).toEqual([
      ['email', 'O e-mail pode ter no máximo 254 caracteres.'],
    ]);
    // Os espaços das pontas não contam para o limite.
    expect(issuesFor(`  ${emailOfLength(254)}  `)).toBeUndefined();
  });

  it('inviteSchema e updateMemberSchema recusam papel desconhecido', () => {
    const expected = [['role', 'Escolha o papel.']];

    for (const role of ['owner', '', undefined]) {
      expect(issuesOf(inviteSchema.safeParse({ email: 'ana@acme.example', role }))).toEqual(
        expected,
      );
      expect(issuesOf(updateMemberSchema.safeParse({ role }))).toEqual(expected);
    }
    expect(updateMemberSchema.parse({ role: 'admin' })).toEqual({ role: 'admin' });
  });
});

describe('membersSchema', () => {
  const member = {
    id: 'vinculo-1',
    userId: 'pessoa-1',
    name: 'Ana Souza',
    email: 'ana@acme.example',
    role: 'admin',
  };
  const invite = {
    id: 'convite-1',
    email: 'bia@acme.example',
    role: 'member',
    createdAt: '2026-11-28T12:00:00.000Z',
  };

  it('membersSchema descarta campos a mais', () => {
    const parsed = membersSchema.parse({
      members: [{ ...member, supabaseId: 'conta-1', avatarUrl: 'https://acme.example/ana.png' }],
      invites: [{ ...invite, teamId: 'equipe-1', invitedById: 'pessoa-1' }],
    });

    expect(parsed).toStrictEqual({ members: [member], invites: [invite] });
  });

  it('exige a data do convite em ISO 8601', () => {
    const result = membersSchema.safeParse({
      members: [],
      invites: [{ ...invite, createdAt: '28/11/2026' }],
    });

    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'invites.0.createdAt',
    ]);
  });
});
