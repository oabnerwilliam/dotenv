import { describe, expect, it } from 'vitest';
import {
  createProjectSchema,
  projectConnectionsInputSchema,
  projectConnectionsSchema,
  projectListSchema,
  updateProjectSchema,
} from '../index';

const issuesOf = (value: unknown) =>
  createProjectSchema
    .safeParse(value)
    .error?.issues.map((issue) => [issue.path.join('.'), issue.message]);

describe('createProjectSchema', () => {
  it('apara o nome e valida o endereço', () => {
    expect(createProjectSchema.parse({ name: '  Atlas ', slug: 'atlas' })).toEqual({
      name: 'Atlas',
      slug: 'atlas',
    });
    expect(issuesOf({ name: '   ', slug: 'atlas' })).toEqual([
      ['name', 'Informe o nome do projeto.'],
    ]);
    expect(issuesOf({ name: 'a'.repeat(61), slug: 'atlas' })).toEqual([
      ['name', 'O nome do projeto pode ter no máximo 60 caracteres.'],
    ]);
    expect(issuesOf({ name: 'Atlas', slug: 'Com Espaço' })).toEqual([
      ['slug', 'Use letras minúsculas, números e hífens, sem hífen no começo ou no fim.'],
    ]);
  });
});

describe('updateProjectSchema', () => {
  it('ignora o slug', () => {
    expect(updateProjectSchema.parse({ name: ' Vega ', slug: 'outro' })).toEqual({ name: 'Vega' });
    expect(updateProjectSchema.safeParse({ name: '' }).success).toBe(false);
  });
});

describe('projectListSchema', () => {
  it('descarta campos a mais', () => {
    const project = { id: '1', name: 'Atlas', slug: 'atlas' };

    expect(projectListSchema.parse([{ ...project, teamId: 'x', archivedAt: null }])).toEqual([
      project,
    ]);
  });
});

describe('conexões do projeto', () => {
  const id = '3f6c1d1e-7a47-4b3b-9a53-1c2d4e5f6a7b';

  it('aceita conexão ou nenhuma, em cada tipo', () => {
    expect(
      projectConnectionsInputSchema.parse({ codeConnectionId: id, trackerConnectionId: null }),
    ).toEqual({ codeConnectionId: id, trackerConnectionId: null });
    expect(
      projectConnectionsInputSchema.parse({ codeConnectionId: null, trackerConnectionId: null }),
    ).toEqual({ codeConnectionId: null, trackerConnectionId: null });
  });

  it('exige os dois campos e recusa identificador inválido', () => {
    expect(projectConnectionsInputSchema.safeParse({ codeConnectionId: id }).success).toBe(false);
    const result = projectConnectionsInputSchema.safeParse({
      codeConnectionId: 'x',
      trackerConnectionId: null,
    });
    expect(result.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
      ['codeConnectionId', 'Escolha uma conexão válida.'],
    ]);
  });

  it('a resposta descarta campos a mais, como a credencial', () => {
    const ref = {
      id,
      name: 'Código da Acme',
      provider: 'plataforma_a',
      providerName: 'Plataforma A',
    };
    expect(
      projectConnectionsSchema.parse({
        code: { ...ref, credentialCipher: 'segredo' },
        tracker: null,
      }),
    ).toEqual({ code: ref, tracker: null });
  });
});
