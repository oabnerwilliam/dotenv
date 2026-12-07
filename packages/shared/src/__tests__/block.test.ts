import { describe, expect, it } from 'vitest';
import {
  BLOCK_REASON_LABEL,
  blockReasonSchema,
  blockSchema,
  environmentViewSchema,
  eventDataSchema,
  unblockSchema,
} from '../index';

const ID = '11111111-1111-4111-8111-111111111111';

describe('blockSchema', () => {
  it('aceita motivo e descrição, com a previsão vazia como null', () => {
    expect(
      blockSchema.parse({ reason: 'db_migration', description: '  Migrando o banco  ' }),
    ).toEqual({ reason: 'db_migration', description: 'Migrando o banco', forecast: null });
    expect(
      blockSchema.parse({ reason: 'other', description: 'x', forecast: null }).forecast,
    ).toBeNull();
  });

  it('aceita uma previsão em ISO UTC', () => {
    const forecast = '2026-12-08T18:00:00.000Z';
    expect(blockSchema.parse({ reason: 'infra', description: 'x', forecast }).forecast).toBe(
      forecast,
    );
  });

  it('exige descrição: vazia ou só com espaços é recusada', () => {
    for (const description of ['', '   ', '\n\t']) {
      expect(blockSchema.safeParse({ reason: 'other', description }).success).toBe(false);
    }
    expect(blockSchema.safeParse({ reason: 'other' }).success).toBe(false);
  });

  it('limita a descrição a 280 caracteres', () => {
    expect(blockSchema.safeParse({ reason: 'other', description: 'a'.repeat(280) }).success).toBe(
      true,
    );
    expect(blockSchema.safeParse({ reason: 'other', description: 'a'.repeat(281) }).success).toBe(
      false,
    );
  });

  it('recusa motivo desconhecido e previsão que não é data', () => {
    expect(blockSchema.safeParse({ reason: 'tedio', description: 'x' }).success).toBe(false);
    expect(blockSchema.safeParse({ description: 'x' }).success).toBe(false);
    expect(
      blockSchema.safeParse({ reason: 'other', description: 'x', forecast: 'amanhã' }).success,
    ).toBe(false);
  });
});

describe('motivos', () => {
  it('têm o rótulo da spec, na ordem', () => {
    expect(blockReasonSchema.options.map((reason) => BLOCK_REASON_LABEL[reason])).toEqual([
      'Migração de banco',
      'Deploy quebrado',
      'Manutenção de infra',
      'Outro',
    ]);
  });
});

describe('unblockSchema', () => {
  it('pede o bloqueio que a pessoa viu', () => {
    expect(unblockSchema.parse({ expectedBlockId: ID })).toEqual({ expectedBlockId: ID });
    expect(unblockSchema.safeParse({}).success).toBe(false);
    expect(unblockSchema.safeParse({ expectedBlockId: 'x' }).success).toBe(false);
  });
});

describe('eventos de bloqueio', () => {
  it('blocked leva motivo e descrição; unblocked não leva nada', () => {
    expect(
      eventDataSchema.safeParse({ type: 'blocked', reason: 'infra', description: 'Troca de rede' })
        .success,
    ).toBe(true);
    expect(eventDataSchema.safeParse({ type: 'blocked', reason: 'infra' }).success).toBe(false);
    expect(eventDataSchema.safeParse({ type: 'unblocked' }).success).toBe(true);
  });
});

describe('o bloqueio no ambiente', () => {
  it('usa o motivo da lista', () => {
    const block = {
      id: ID,
      by: { userId: ID, name: 'Ana', avatarUrl: null },
      reason: 'Migração de banco',
      description: 'x',
      forecast: null,
      createdAt: '2026-12-07T12:00:00.000Z',
    };
    const shape = environmentViewSchema.shape.block.unwrap();
    expect(shape.safeParse(block).success).toBe(false);
    expect(shape.safeParse({ ...block, reason: 'db_migration' }).success).toBe(true);
  });
});
