import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ZodType } from 'zod';
import {
  environmentUpdateSchema,
  rulesUpdateSchema,
  serviceUpdateSchema,
  ENV_TYPE_LABEL,
  ENVIRONMENT_LIMIT,
  environmentInputSchema,
  environmentListSchema,
  envTypeSchema,
  rulesResponseSchema,
  rulesSchema,
  SERVICE_LIMIT,
  serviceInputSchema,
  serviceListSchema,
  serviceOrderSchema,
} from '../index';

const service = {
  name: 'ui',
  repositoryExternalId: 'acme/atlas-ui',
  repositoryUrl: null,
  baseBranch: 'main',
};
const environment = { name: 'Homologação', type: 'internal', pipelineEnvironment: 'homolog' };
const rules = {
  ticketRegex: String.raw`[A-Z]+-\d+`,
  defaultDuration: 'D1',
  validateConsistency: true,
  releaseOnStatus: false,
  releaseStatuses: [],
  releaseOnMerge: false,
  trackerProjectKey: '',
  autoMarkInUse: true,
  autoFillTicket: true,
  autoFollowAssignee: true,
};

const issuesOf = (schema: ZodType, value: unknown) =>
  schema.safeParse(value).error?.issues.map((issue) => [issue.path.join('.'), issue.message]) ?? [];

describe('textos de entrada', () => {
  it('apara os textos e troca opcional vazio por null', () => {
    expect(
      serviceInputSchema.parse({
        name: '  ui ',
        repositoryExternalId: '  ',
        repositoryUrl: ' ',
        baseBranch: ' main\n',
      }),
    ).toEqual({
      name: 'ui',
      repositoryExternalId: null,
      repositoryUrl: null,
      baseBranch: 'main',
    });
    expect(
      serviceInputSchema.parse({ ...service, repositoryExternalId: ' acme/ui ' })
        .repositoryExternalId,
    ).toBe('acme/ui');
    expect(
      serviceInputSchema.parse({ ...service, repositoryUrl: ' https://example.com/acme/ui ' })
        .repositoryUrl,
    ).toBe('https://example.com/acme/ui');
    expect(
      environmentInputSchema.parse({ name: ' Vega ', type: 'base', pipelineEnvironment: '' }),
    ).toEqual({ name: 'Vega', type: 'base', pipelineEnvironment: null });
    expect(
      environmentInputSchema.parse({ ...environment, pipelineEnvironment: null })
        .pipelineEnvironment,
    ).toBeNull();
    expect(rulesSchema.parse({ ...rules, ticketRegex: `  ${rules.ticketRegex}\n` })).toEqual(rules);
  });

  const fields = [
    {
      field: 'nome do serviço',
      schema: serviceInputSchema,
      base: service,
      key: 'name',
      max: 40,
      required: 'Informe o nome do serviço.',
      tooLong: 'O nome do serviço pode ter no máximo 40 caracteres.',
      invalid: 'O nome do serviço tem caracteres que não são permitidos.',
    },
    {
      field: 'repositório',
      schema: serviceInputSchema,
      base: service,
      key: 'repositoryExternalId',
      max: 200,
      required: null,
      tooLong: 'O caminho do repositório pode ter no máximo 200 caracteres.',
      invalid: 'O caminho do repositório tem caracteres que não são permitidos.',
    },
    {
      field: 'branch base',
      schema: serviceInputSchema,
      base: service,
      key: 'baseBranch',
      max: 120,
      required: 'Informe a branch base.',
      tooLong: 'A branch base pode ter no máximo 120 caracteres.',
      invalid: 'A branch base tem caracteres que não são permitidos.',
    },
    {
      field: 'nome do ambiente',
      schema: environmentInputSchema,
      base: environment,
      key: 'name',
      max: 40,
      required: 'Informe o nome do ambiente.',
      tooLong: 'O nome do ambiente pode ter no máximo 40 caracteres.',
      invalid: 'O nome do ambiente tem caracteres que não são permitidos.',
    },
    {
      field: 'ambiente no pipeline',
      schema: environmentInputSchema,
      base: environment,
      key: 'pipelineEnvironment',
      max: 80,
      required: null,
      tooLong: 'O ambiente no pipeline pode ter no máximo 80 caracteres.',
      invalid: 'O ambiente no pipeline tem caracteres que não são permitidos.',
    },
  ];

  describe.each(fields)('$field', ({ schema, base, key, max, required, tooLong, invalid }) => {
    const issuesFor = (value: unknown) => issuesOf(schema, { ...base, [key]: value });

    it('aceita até o tamanho máximo', () => {
      expect(issuesFor('a'.repeat(max))).toEqual([]);
      expect(issuesFor('a'.repeat(max + 1))).toEqual([[key, tooLong]]);
    });

    // Escritos como `\u....` porque no código-fonte não apareceriam.
    it.each([
      ['nulo', 'At\u0000las'],
      ['quebra de linha', 'At\nlas'],
      ['largura zero', 'At​las'],
      ['inversão de direção', 'At‮las'],
      ['preenchedor hangul', 'Atㅤlas'],
      ['substituto solto', 'At\uD800las'],
      ['só um invisível', '​'],
    ])('recusa nomes invisíveis, longos e com controle: %s', (_label, value) => {
      expect(issuesFor(value)).toEqual([[key, invalid]]);
    });

    it('trata o campo vazio ou ausente', () => {
      expect(issuesFor('   ')).toEqual(required ? [[key, required]] : []);
      expect(issuesFor(undefined)).toEqual([[key, required ?? invalid]]);
      expect(issuesFor(12)).toEqual([[key, required ?? invalid]]);
    });
  });

  it('nome decomposto sai em NFC e a caixa é mantida', () => {
    // "ã" escrito como a letra seguida do til.
    const decomposed = 'Homologação UI';
    const composed = 'Homologação UI';

    expect(serviceInputSchema.parse({ ...service, name: decomposed }).name).toBe(composed);
    expect(environmentInputSchema.parse({ ...environment, name: decomposed }).name).toBe(composed);
    // O limite vale para o nome já composto.
    expect(issuesOf(serviceInputSchema, { ...service, name: 'ã'.repeat(40) })).toEqual([]);
  });

  describe.each([
    ['serviço', serviceInputSchema, service],
    ['ambiente', environmentInputSchema, environment],
  ])('limite bruto do nome do %s', (subject, schema, base) => {
    const tooLong = [['name', `O nome do ${subject} pode ter no máximo 40 caracteres.`]];

    afterEach(() => {
      vi.restoreAllMocks();
    });

    // Normalizar dezenas de milhares de marcas combinantes ocupa a API por quase um segundo.
    it('recusa um texto enorme antes de normalizar', () => {
      const huge = `a${'̖́'.repeat(25_000)}`;
      const normalize = vi.spyOn(String.prototype, 'normalize');

      const issues = issuesOf(schema, { ...base, name: huge });

      expect(normalize).not.toHaveBeenCalled();
      expect(issues).toEqual(tooLong);
    });

    it('aceita espaços nas pontas até 400 caracteres no total', () => {
      const name = 'a'.repeat(40);
      const padded = `${' '.repeat(180)}${name}${' '.repeat(180)}`;

      expect(schema.parse({ ...base, name: padded })).toMatchObject({ name });
      expect(issuesOf(schema, { ...base, name: padded.padEnd(401) })).toEqual(tooLong);
    });
  });

  it('recusa tipo de ambiente desconhecido', () => {
    for (const type of ['', 'Interno', undefined]) {
      expect(issuesOf(environmentInputSchema, { ...environment, type })).toEqual([
        ['type', 'Escolha o tipo.'],
      ]);
    }
  });
});

describe('limite de ambientes', () => {
  it('um projeto aceita até 50 ambientes', () => {
    expect(ENVIRONMENT_LIMIT).toBe(50);
  });
});

describe('serviceOrderSchema', () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const ids = (count: number) => Array.from({ length: count }, (_, index) => id(index));

  it('aceita de nenhum a 50 ids', () => {
    expect(SERVICE_LIMIT).toBe(50);
    expect(serviceOrderSchema.parse({ ids: [] })).toEqual({ ids: [] });
    expect(serviceOrderSchema.parse({ ids: ids(50) }).ids).toHaveLength(50);
  });

  it('ordem recusa id repetido, id que não é uuid e mais de 50', () => {
    expect(issuesOf(serviceOrderSchema, { ids: [id(1), id(1)] })).toEqual([
      ['ids', 'A lista de serviços tem itens repetidos.'],
    ]);
    expect(issuesOf(serviceOrderSchema, { ids: [id(1), 'abc'] })).toEqual([
      ['ids.1', 'Identificador de serviço inválido.'],
    ]);
    expect(issuesOf(serviceOrderSchema, { ids: ids(51) })).toEqual([
      ['ids', 'Um projeto pode ter no máximo 50 serviços.'],
    ]);
    expect(issuesOf(serviceOrderSchema, {})).toEqual([['ids', 'Informe a ordem dos serviços.']]);
  });
});

describe('rulesResponseSchema', () => {
  it('traz o padrão sugerido pela plataforma de tarefas, ou null', () => {
    expect(rulesResponseSchema.parse({ ...rules, version: 0, suggestedTicketRegex: null })).toEqual(
      {
        ...rules,
        version: 0,
        suggestedTicketRegex: null,
      },
    );
    expect(
      rulesResponseSchema.parse({
        ...rules,
        version: 0,
        suggestedTicketRegex: String.raw`AB#\d+`,
        extra: 1,
      }).suggestedTicketRegex,
    ).toBe(String.raw`AB#\d+`);
  });
});

describe('rulesSchema', () => {
  it.each([
    ['', 'Informe o padrão do ticket.'],
    ['   ', 'Informe o padrão do ticket.'],
    ['a'.repeat(101), 'O padrão pode ter no máximo 100 caracteres.'],
    ['(', 'Este padrão é inválido ou não é suportado.'],
    ['a{1000}b{1000}', 'Este padrão é complexo demais. Simplifique.'],
    // O motor de regex aceitaria estes, mas o banco não grava o nulo e os demais não aparecem.
    ['AC\u0000', 'Este padrão é inválido ou não é suportado.'],
    ['AC​-1', 'Este padrão é inválido ou não é suportado.'],
    [undefined, 'Informe o padrão do ticket.'],
  ])(
    'rulesSchema leva a mensagem do validateTicketRegex ao campo ticketRegex: %j',
    (ticketRegex, message) => {
      expect(issuesOf(rulesSchema, { ...rules, ticketRegex })).toEqual([['ticketRegex', message]]);
    },
  );

  it('exige o prazo e a validação de consistência', () => {
    expect(
      issuesOf(rulesSchema, { ...rules, defaultDuration: 'D2', validateConsistency: 'true' }),
    ).toEqual([
      ['defaultDuration', 'Escolha o prazo.'],
      ['validateConsistency', 'Informe se a consistência deve ser validada.'],
    ]);
  });

  it.each([
    ['autoMarkInUse', 'Informe se o deploy marca o ambiente em uso.'],
    ['autoFillTicket', 'Informe se o ticket pela branch está ligado.'],
    ['autoFollowAssignee', 'Informe se o Dev acompanha o responsável do ticket.'],
  ])('exige a automação %s, ligada ou desligada', (field, message) => {
    expect(issuesOf(rulesSchema, { ...rules, [field]: undefined })).toEqual([[field, message]]);
    expect(rulesSchema.parse({ ...rules, [field]: false })).toEqual({ ...rules, [field]: false });
    const saved = { ...rules, version: 0, suggestedTicketRegex: null };
    expect(issuesOf(rulesResponseSchema, { ...saved, [field]: undefined })).toHaveLength(1);
  });
});

describe('repositório: endereço', () => {
  it.each([
    ['http://example.com/acme/ui', 'O endereço do repositório precisa usar https.'],
    [
      'https://user:pw@example.com/acme/ui',
      'O endereço do repositório não pode ter usuário nem senha.',
    ],
    ['não é endereço', 'Informe um endereço válido, como https://git.acme.example/acme/ui.'],
  ])('recusa %j', (repositoryUrl, message) => {
    expect(issuesOf(serviceInputSchema, { ...service, repositoryUrl })).toEqual([
      ['repositoryUrl', message],
    ]);
  });

  it('recusa endereço acima de 300 caracteres', () => {
    const repositoryUrl = `https://example.com/${'a'.repeat(300)}`;
    expect(issuesOf(serviceInputSchema, { ...service, repositoryUrl })).toEqual([
      ['repositoryUrl', 'O endereço do repositório pode ter no máximo 300 caracteres.'],
    ]);
  });
});

describe('tipos de ambiente', () => {
  it('todo tipo tem rótulo', () => {
    expect(envTypeSchema.options).toEqual(['internal', 'external', 'base']);
    expect(ENV_TYPE_LABEL).toEqual({ internal: 'Interno', external: 'Externo', base: 'Base' });
  });
});

describe('respostas', () => {
  it('descartam campos a mais', () => {
    const savedService = { ...service, id: '1', order: 0, version: 2 };
    const savedEnvironment = { ...environment, id: '2', slug: 'homologacao', settingsVersion: 1 };

    expect(serviceListSchema.parse([{ ...savedService, projectId: 'x' }])).toEqual([savedService]);
    expect(environmentListSchema.parse([{ ...savedEnvironment, projectId: 'x' }])).toEqual([
      savedEnvironment,
    ]);
  });
});

describe('corpos de edição levam a versão', () => {
  it.each([
    ['serviço', serviceUpdateSchema, service],
    ['ambiente', environmentUpdateSchema, environment],
    ['regras', rulesUpdateSchema, rules],
  ])('%s: aceita a versão e recusa faltando, negativa ou quebrada', (_name, schema, body) => {
    expect(schema.safeParse({ ...body, version: 0 }).success).toBe(true);
    for (const version of [undefined, -1, 1.5, '0']) {
      expect(schema.safeParse({ ...body, version }).success).toBe(false);
    }
  });
});

describe('rulesSchema: liberação automática', () => {
  it('vem desligada e aceita ligar com status e chave do projeto', () => {
    expect(rulesSchema.parse(rules).releaseOnStatus).toBe(false);
    const on = {
      ...rules,
      releaseOnStatus: true,
      releaseStatuses: [' Concluído ', 'Closed'],
      trackerProjectKey: ' ACME ',
    };
    expect(rulesSchema.parse(on)).toMatchObject({
      releaseStatuses: ['Concluído', 'Closed'],
      trackerProjectKey: 'ACME',
    });
  });

  it('recusa ligar a liberação pelo ticket sem status ou sem chave do projeto', () => {
    expect(
      issuesOf(rulesSchema, { ...rules, releaseOnStatus: true, trackerProjectKey: 'ACME' }),
    ).toEqual([['releaseStatuses', 'Escolha ao menos um status para liberar pelo ticket.']]);
    expect(
      issuesOf(rulesSchema, { ...rules, releaseOnStatus: true, releaseStatuses: ['Concluído'] }),
    ).toEqual([['trackerProjectKey', 'Informe a chave do projeto para listar os status.']]);
  });

  it('recusa chave de projeto fora do formato e status demais', () => {
    expect(issuesOf(rulesSchema, { ...rules, trackerProjectKey: '1ACME' })).toEqual([
      ['trackerProjectKey', 'Use só letras, números e _, começando por letra (por exemplo, ACME).'],
    ]);
    expect(
      issuesOf(rulesSchema, {
        ...rules,
        releaseStatuses: Array.from({ length: 21 }, (_, index) => `S${index}`),
      }),
    ).toEqual([['releaseStatuses', 'Escolha no máximo 20 status.']]);
  });

  it('a regra de merge liga sozinha', () => {
    expect(rulesSchema.parse({ ...rules, releaseOnMerge: true }).releaseOnMerge).toBe(true);
  });
});
