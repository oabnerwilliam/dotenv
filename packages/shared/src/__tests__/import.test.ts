import { describe, expect, it } from 'vitest';
import {
  ENVIRONMENT_LIMIT,
  environmentImportInputSchema,
  environmentSuggestionsSchema,
  SERVICE_LIMIT,
  serviceImportInputSchema,
  serviceImportResultSchema,
} from '../index';

const item = { name: 'homolog', type: 'internal', pipelineEnvironment: 'homolog' };

describe('importação de serviços', () => {
  it('aceita ids de repositório e tira repetidos e espaços', () => {
    const parsed = serviceImportInputSchema.parse({
      repositories: [' acme/atlas-ui ', 'acme/atlas-server', 'acme/atlas-ui'],
    });
    expect(parsed.repositories).toEqual(['acme/atlas-ui', 'acme/atlas-server']);
  });

  it('exige ao menos um e respeita o limite de serviços', () => {
    expect(serviceImportInputSchema.safeParse({ repositories: [] }).success).toBe(false);
    const many = Array.from({ length: SERVICE_LIMIT + 1 }, (_, i) => `acme/r${i}`);
    expect(serviceImportInputSchema.safeParse({ repositories: many }).success).toBe(false);
  });

  it('recusa id vazio ou longo demais', () => {
    expect(serviceImportInputSchema.safeParse({ repositories: [''] }).success).toBe(false);
    expect(serviceImportInputSchema.safeParse({ repositories: ['a'.repeat(201)] }).success).toBe(
      false,
    );
  });

  it('o resultado traz os criados e os ignorados', () => {
    const ok = serviceImportResultSchema.safeParse({ created: [], skipped: ['acme/atlas-ui'] });
    expect(ok.success).toBe(true);
  });
});

describe('importação de ambientes', () => {
  it('cada item passa pelas regras do cadastro manual', () => {
    expect(environmentImportInputSchema.safeParse({ items: [item] }).success).toBe(true);
    const bad = environmentImportInputSchema.safeParse({ items: [{ ...item, type: 'outro' }] });
    expect(bad.success).toBe(false);
  });

  it('exige ao menos um e respeita o limite', () => {
    expect(environmentImportInputSchema.safeParse({ items: [] }).success).toBe(false);
    const many = Array.from({ length: ENVIRONMENT_LIMIT + 1 }, (_, i) => ({
      ...item,
      name: `env${i}`,
    }));
    expect(environmentImportInputSchema.safeParse({ items: many }).success).toBe(false);
  });

  it('recusa nomes repetidos sem diferenciar caixa', () => {
    const result = environmentImportInputSchema.safeParse({
      items: [item, { ...item, name: 'HOMOLOG' }],
    });
    expect(result.success).toBe(false);
  });

  it('a sugestão traz ambientes, serviços que falharam e ignorados', () => {
    const parsed = environmentSuggestionsSchema.safeParse({
      environments: [{ name: 'homolog', services: ['ui'], imported: false }],
      failed: ['server'],
      ignored: 1,
    });
    expect(parsed.success).toBe(true);
  });
});
