import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  CONNECTION_KIND_LABEL,
  CONNECTION_LIMIT,
  CONNECTION_STATE_LABEL,
  connectionCreateSchema,
  connectionListSchema,
  connectionStateSchema,
  connectionUpdateSchema,
  connectionViewSchema,
  providerListSchema,
  repositoryListSchema,
} from '../index';

const create = {
  kind: 'code',
  provider: 'plataforma_a',
  name: 'Código da Acme',
  baseUrl: null,
  token: 'tok_abc123',
};

const issuesOf = (schema: ZodType, value: unknown) =>
  schema.safeParse(value).error?.issues.map((issue) => [issue.path.join('.'), issue.message]) ?? [];

describe('conexão: criar', () => {
  it('aceita o caso comum e apara o nome e o token', () => {
    expect(
      connectionCreateSchema.parse({
        ...create,
        name: '  Código da Acme ',
        token: ' tok_abc123\n',
      }),
    ).toEqual(create);
  });

  it('endereço base vazio vira null e https é aceito', () => {
    expect(connectionCreateSchema.parse({ ...create, baseUrl: '  ' }).baseUrl).toBeNull();
    expect(
      connectionCreateSchema.parse({ ...create, baseUrl: 'https://git.acme.example/' }).baseUrl,
    ).toBe('https://git.acme.example/');
  });

  it.each([
    ['http://git.acme.example', 'O endereço base precisa usar https.'],
    ['git.acme.example', 'Informe um endereço válido, como https://git.acme.example.'],
    ['https://user:senha@git.acme.example', 'O endereço base não pode ter usuário nem senha.'],
  ])('recusa o endereço %s', (baseUrl, message) => {
    expect(issuesOf(connectionCreateSchema, { ...create, baseUrl })).toEqual([
      ['baseUrl', message],
    ]);
  });

  it('recusa tipo e plataforma inválidos', () => {
    expect(issuesOf(connectionCreateSchema, { ...create, kind: 'x' }).map((i) => i[0])).toEqual([
      'kind',
    ]);
    expect(
      issuesOf(connectionCreateSchema, { ...create, provider: 'Plataforma A!' }).map((i) => i[0]),
    ).toEqual(['provider']);
  });

  it('recusa nome vazio e comprido demais', () => {
    expect(issuesOf(connectionCreateSchema, { ...create, name: ' ' })).toEqual([
      ['name', 'Informe o nome da conexão.'],
    ]);
    expect(issuesOf(connectionCreateSchema, { ...create, name: 'a'.repeat(61) })).toEqual([
      ['name', 'O nome da conexão pode ter no máximo 60 caracteres.'],
    ]);
  });

  it('recusa token vazio, com espaço no meio, enorme ou com caractere de controle', () => {
    expect(issuesOf(connectionCreateSchema, { ...create, token: '' })).toEqual([
      ['token', 'Informe o token de acesso.'],
    ]);
    for (const token of ['a b', 'a\u0000b', 'a'.repeat(4097)]) {
      expect(issuesOf(connectionCreateSchema, { ...create, token }).map((i) => i[0])).toEqual([
        'token',
      ]);
    }
  });

  it('a mensagem de erro nunca repete o token', () => {
    const token = 'segredo com espaço';
    const result = connectionCreateSchema.safeParse({ ...create, token });
    expect(JSON.stringify(result.error?.issues)).not.toContain('segredo');
  });
});

describe('conexão: editar', () => {
  it('o token é opcional: ausente mantém o salvo', () => {
    expect(connectionUpdateSchema.parse({ name: 'Nova', baseUrl: null })).toEqual({
      name: 'Nova',
      baseUrl: null,
    });
    expect(connectionUpdateSchema.parse({ name: 'Nova', baseUrl: null, token: '' }).token).toBe(
      undefined,
    );
  });

  it('token só com espaços conta como vazio', () => {
    expect(connectionUpdateSchema.parse({ name: 'N', baseUrl: null, token: '   ' }).token).toBe(
      undefined,
    );
    expect(
      issuesOf(connectionUpdateSchema, { name: 'N', baseUrl: null, token: 'a b' }),
    ).toHaveLength(1);
  });

  it('não aceita trocar tipo nem plataforma', () => {
    expect(connectionUpdateSchema.parse({ name: 'N', baseUrl: null, kind: 'tracker' })).toEqual({
      name: 'N',
      baseUrl: null,
    });
  });
});

describe('conexão: respostas', () => {
  const view = {
    id: '5f6ad2c8-5a8e-4c3a-9a40-0d5f2c0a1b11',
    kind: 'tracker',
    provider: 'plataforma_b',
    providerName: 'Plataforma B',
    name: 'Tarefas',
    baseUrl: null,
    state: 'unchecked',
    lastCheckedAt: null,
  };

  it('descarta campos desconhecidos, como uma credencial', () => {
    const parsed = connectionViewSchema.parse({ ...view, token: 'x', credentialCipher: 'y' });
    expect(parsed).toEqual(view);
  });

  it('lista conexões e provedores', () => {
    expect(connectionListSchema.parse([view])).toEqual([view]);
    expect(
      providerListSchema.parse([
        {
          id: 'plataforma_a',
          kind: 'code',
          displayName: 'Plataforma A',
          acceptsBaseUrl: true,
          requiresBaseUrl: false,
          defaultTicketRegex: null,
          tokenHint: null,
          canTest: true,
        },
        {
          id: 'plataforma_b',
          kind: 'tracker',
          displayName: 'Plataforma B',
          acceptsBaseUrl: true,
          requiresBaseUrl: true,
          defaultTicketRegex: String.raw`[A-Z]+-\d+`,
          tokenHint: null,
          canTest: false,
        },
      ]),
    ).toHaveLength(2);
  });

  it('a plataforma diz se tem teste; sem o campo, a resposta é recusada', () => {
    const base = {
      id: 'plataforma_a',
      kind: 'code',
      displayName: 'Plataforma A',
      acceptsBaseUrl: true,
      requiresBaseUrl: false,
      defaultTicketRegex: null,
      tokenHint: null,
    };
    expect(providerListSchema.safeParse([base]).success).toBe(false);
    expect(providerListSchema.safeParse([{ ...base, canTest: false }]).success).toBe(true);
  });

  it('lista de repositórios: caminho, nome, endereço, branch padrão e se está completa', () => {
    const list = {
      repositories: [
        {
          externalId: 'acme/atlas-ui',
          name: 'atlas-ui',
          url: 'https://git.acme.example/acme/atlas-ui',
          defaultBranch: 'main',
        },
      ],
      complete: true,
    };
    expect(repositoryListSchema.parse(list)).toEqual(list);
    expect(repositoryListSchema.safeParse({ repositories: [] }).success).toBe(false);
  });

  it('todo estado e tipo tem rótulo em português', () => {
    for (const state of connectionStateSchema.options) {
      expect(CONNECTION_STATE_LABEL[state]).toBeTruthy();
    }
    expect(CONNECTION_KIND_LABEL).toEqual({ code: 'Código', tracker: 'Tarefas' });
    expect(CONNECTION_LIMIT).toBe(20);
  });
});
