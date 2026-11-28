import { describe, expect, it } from 'vitest';
import {
  createProjectSchema,
  createTeamSchema,
  sanitizeName,
  slugify,
  slugSchema,
  updateProjectSchema,
} from '../index';

describe('slugify', () => {
  it('tira acentos e pontuação e usa hífens', () => {
    expect(slugify('Estúdio Órion!')).toBe('estudio-orion');
    expect(slugify('  Acme -- Ação & Cia.  ')).toBe('acme-acao-cia');
  });

  it('corta texto longo em 40 sem deixar hífen no fim', () => {
    expect(slugify('a'.repeat(50))).toBe('a'.repeat(40));
    expect(slugify(`${'a'.repeat(39)} atlas`)).toBe('a'.repeat(39));
  });

  it('devolve vazio quando só há símbolos', () => {
    expect(slugify('!!! --- ???')).toBe('');
  });
});

describe('slugSchema', () => {
  it('aceita letras minúsculas, números e hífens, de 2 a 40 caracteres', () => {
    for (const slug of ['acme-2', 'ab', 'a'.repeat(40)]) {
      expect(slugSchema.safeParse(slug).success, slug).toBe(true);
    }
  });

  it('recusa maiúsculas, espaços, hífen nas pontas, 1 e 41 caracteres', () => {
    const invalid = [
      'Acme',
      'acme 2',
      ' acme',
      '-acme',
      'acme-',
      'acme--2',
      'estúdio',
      'a',
      'a'.repeat(41),
    ];

    for (const slug of invalid) {
      expect(slugSchema.safeParse(slug).success, slug).toBe(false);
    }
  });

  it('explica o erro em português', () => {
    const message = (value: unknown) => slugSchema.safeParse(value).error?.issues[0]?.message;

    expect(message('a')).toBe('O endereço precisa ter pelo menos 2 caracteres.');
    expect(message('a'.repeat(41))).toBe('O endereço pode ter no máximo 40 caracteres.');
    for (const slug of ['-acme', 'acme-', 'Acme']) {
      expect(message(slug), slug).toBe(
        'Use letras minúsculas, números e hífens, sem hífen no começo ou no fim.',
      );
    }
    expect(message('')).toBe('Informe o endereço.');
    expect(message(undefined)).toBe('Informe o endereço.');
  });
});

describe('createTeamSchema', () => {
  const valid = { name: 'Acme', slug: 'acme', project: { name: 'Atlas', slug: 'atlas' } };
  const issuesOf = (value: unknown) =>
    createTeamSchema
      .safeParse(value)
      .error?.issues.map((issue) => [issue.path.join('.'), issue.message]);

  it('apara os espaços dos nomes', () => {
    const parsed = createTeamSchema.parse({
      ...valid,
      name: '  Acme  ',
      project: { name: '  Atlas ', slug: 'atlas' },
    });

    expect(parsed).toEqual(valid);
  });

  it('aponta o caminho do erro', () => {
    expect(issuesOf({ ...valid, project: { name: '   ', slug: 'atlas' } })).toEqual([
      ['project.name', 'Informe o nome do projeto.'],
    ]);
    expect(issuesOf({ ...valid, name: '', project: { name: 'Atlas', slug: 'a' } })).toEqual([
      ['name', 'Informe o nome da equipe.'],
      ['project.slug', 'O endereço precisa ter pelo menos 2 caracteres.'],
    ]);
  });

  it('limita os nomes a 60 caracteres', () => {
    const name = 'a'.repeat(60);
    const longName = `${name}a`;

    expect(
      createTeamSchema.safeParse({ ...valid, name, project: { name, slug: 'atlas' } }).success,
    ).toBe(true);
    expect(
      issuesOf({ ...valid, name: longName, project: { name: longName, slug: 'atlas' } }),
    ).toEqual([
      ['name', 'O nome da equipe pode ter no máximo 60 caracteres.'],
      ['project.name', 'O nome do projeto pode ter no máximo 60 caracteres.'],
    ]);
  });

  it('responde em português quando faltam campos', () => {
    expect(issuesOf({})).toEqual([
      ['name', 'Informe o nome da equipe.'],
      ['slug', 'Informe o endereço.'],
      ['project', 'Informe o primeiro projeto.'],
    ]);
  });
});

// Os caracteres são escritos como `\u....` de propósito: no código-fonte eles não apareceriam.
describe('nomes de equipe e de projeto', () => {
  const team = { name: 'Acme', slug: 'acme', project: { name: 'Atlas', slug: 'atlas' } };
  const messagesFor = (name: string) =>
    [
      createTeamSchema.safeParse({ ...team, name }),
      createTeamSchema.safeParse({ ...team, project: { name, slug: 'atlas' } }),
      createProjectSchema.safeParse({ name, slug: 'atlas' }),
      updateProjectSchema.safeParse({ name }),
    ].map((result) => result.error?.issues[0]?.message);

  it.each([
    ['nulo', '\u0000'],
    ['quebra de linha', '\n'],
    ['tabulação', '\t'],
    ['espaço de largura zero', '\u200B'],
    ['inversão de direção do texto', '\u202E'],
    ['separador de linha', '\u2028'],
    ['separador de parágrafo', '\u2029'],
    ['preenchedor hangul inicial', '\u115F'],
    ['preenchedor hangul medial', '\u1160'],
    ['braille em branco', '\u2800'],
    ['preenchedor hangul', '\u3164'],
    ['preenchedor hangul de meia largura', '\uFFA0'],
    ['substituto alto solto', '\uD800'],
    ['substituto baixo solto', '\uDC00'],
  ])('nomes recusam caracteres de controle e invisíveis: %s', (_label, character) => {
    const project = 'O nome do projeto tem caracteres que não são permitidos.';

    expect(messagesFor(`At${character}las`)).toEqual([
      'O nome da equipe tem caracteres que não são permitidos.',
      project,
      project,
      project,
    ]);
  });

  // Sem proibir os caracteres: sozinhos eles não desenham nada, junto de uma letra são legítimos.
  it.each([
    ['unidor de grafemas', '͏'],
    ['seletor de variação', '️'],
    ['vogal inerente khmer', '឴'],
    ['seletor mongol', '᠋'],
    ['seletor de variação suplementar', '\u{E0100}'],
    ['acento solto', '́'],
    ['vários, separados por espaço', '͏ ️́'],
  ])('nomes recusam o que não desenha nada: %s', (_label, name) => {
    const project = 'O nome do projeto tem caracteres que não são permitidos.';
    const issues = createProjectSchema.safeParse({ name, slug: 'atlas' }).error?.issues;

    expect(messagesFor(name)).toEqual([
      'O nome da equipe tem caracteres que não são permitidos.',
      project,
      project,
      project,
    ]);
    expect(issues).toHaveLength(1);
  });

  it.each([
    'Estúdio Órion',
    'Ação & Cia. 2',
    'Atlas 🚀',
    'Vega ❤️',
    '❤️',
    '1️⃣',
    // Acentos decompostos (letra seguida da marca).
    'Estédio Órion',
    'At͏las',
  ])('aceitam "%s"', (name) => {
    expect(messagesFor(name)).toEqual([undefined, undefined, undefined, undefined]);
  });
});

describe('sanitizeName', () => {
  it('sanitizeName remove controle e invisíveis sem colar palavras', () => {
    // Quebra, tabulação, nulo e separadores viram um espaço.
    for (const separator of ['\n', '\r\n', '\t', '\u0000', '\u2028', '\u2029']) {
      expect(sanitizeName(`Ana${separator}Souza`), JSON.stringify(separator)).toBe('Ana Souza');
    }
    // Os de formato somem sem deixar espaço.
    expect(sanitizeName('An\u202Ea Sou\u200Bza')).toBe('Ana Souza');
    expect(sanitizeName('  Ana \u200B  Souza \n')).toBe('Ana Souza');
    expect(sanitizeName('\u200B\u202E\uFEFF \n')).toBe('');
    expect(sanitizeName('Estúdio Órion 🚀 ❤️')).toBe('Estúdio Órion 🚀 ❤️');
  });

  it('sanitizeName troca os em branco por espaço e remove substitutos soltos', () => {
    for (const blank of ['\u115F', '\u1160', '\u2800', '\u3164', '\uFFA0']) {
      expect(sanitizeName(`Ana${blank}Souza`), JSON.stringify(blank)).toBe('Ana Souza');
    }
    expect(sanitizeName('\u115F\u1160\u2800 \u3164\uFFA0')).toBe('');
    expect(sanitizeName('An\uD800a Sou\uDC00za')).toBe('Ana Souza');
    expect(sanitizeName('\uD800\uDC00\uD800')).toBe('\uD800\uDC00');
    expect(sanitizeName('Atlas 🚀')).toBe('Atlas 🚀');
  });

  it('sanitizeName devolve vazio quando nada no nome desenha', () => {
    for (const name of ['͏', '️', '឴', '᠋', '\u{E0100}', '́ ͏\n']) {
      expect(sanitizeName(name), JSON.stringify(name)).toBe('');
    }
    // No meio de um nome visível, ficam como vieram.
    for (const name of ['At͏las', 'Vega ❤️', 'Órion']) {
      expect(sanitizeName(name), JSON.stringify(name)).toBe(name);
    }
  });

  it('não corta o tamanho', () => {
    expect(sanitizeName('a'.repeat(200))).toBe('a'.repeat(200));
  });
});
