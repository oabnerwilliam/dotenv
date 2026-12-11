import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  deployObservationSchema,
  deployReadingSchema,
  deployNoticeResultSchema,
  deployNoticeSchema,
  INGEST_TOKEN_PATTERN,
  generateIngestTokenSchema,
  ingestTokenCreatedSchema,
  pipelineNoticeViewSchema,
  ticketReadingSchema,
} from '../index';

const notice = { environment: 'lyra', service: 'api', branch: 'feat/ABC-12-frete' };

const issuesOf = (schema: ZodType, value: unknown) =>
  schema.safeParse(value).error?.issues.map((issue) => [issue.path.join('.'), issue.message]) ?? [];

describe('aviso de deploy', () => {
  it('aceita só o necessário e apara as pontas', () => {
    expect(
      deployNoticeSchema.parse({ environment: ' lyra ', service: 'api ', branch: ' feat/x' }),
    ).toEqual({ environment: 'lyra', service: 'api', branch: 'feat/x' });
  });

  it('aceita commit e hora', () => {
    const parsed = deployNoticeSchema.parse({
      ...notice,
      commit: 'A1B2C3D',
      deployedAt: '2026-12-06T10:30:00Z',
    });
    // O commit é guardado em minúsculas; a hora vira o instante normalizado.
    expect(parsed.commit).toBe('a1b2c3d');
    expect(parsed.deployedAt).toBe('2026-12-06T10:30:00.000Z');
  });

  it('commit e hora vazios ou nulos saem ausentes', () => {
    const parsed = deployNoticeSchema.parse({ ...notice, commit: '', deployedAt: null });
    expect(parsed).toEqual(notice);
  });

  it.each(['environment', 'service', 'branch'])('exige %s', (field) => {
    const body: Record<string, unknown> = { ...notice };
    delete body[field];
    expect(issuesOf(deployNoticeSchema, body).map(([path]) => path)).toEqual([field]);
    expect(issuesOf(deployNoticeSchema, { ...body, [field]: '   ' }).map(([path]) => path)).toEqual(
      [field],
    );
  });

  it('recusa texto longo, caractere de controle e valor que não é texto', () => {
    expect(issuesOf(deployNoticeSchema, { ...notice, environment: 'a'.repeat(101) })).toEqual([
      ['environment', 'O ambiente pode ter no máximo 100 caracteres.'],
    ]);
    expect(issuesOf(deployNoticeSchema, { ...notice, branch: 'a'.repeat(256) })).toEqual([
      ['branch', 'A branch pode ter no máximo 255 caracteres.'],
    ]);
    expect(issuesOf(deployNoticeSchema, { ...notice, service: 'api\u0000' })).toEqual([
      ['service', 'O serviço tem caracteres que não são permitidos.'],
    ]);
    expect(issuesOf(deployNoticeSchema, { ...notice, branch: 12 })[0]?.[0]).toBe('branch');
  });

  it('recusa commit que não é hexadecimal de 7 a 64 caracteres', () => {
    for (const commit of ['abc12', 'zzzzzzz', 'a'.repeat(65), 'abc 1234']) {
      expect(issuesOf(deployNoticeSchema, { ...notice, commit }).map(([path]) => path)).toEqual([
        'commit',
      ]);
    }
  });

  it('recusa hora que não é uma data e hora completa', () => {
    for (const deployedAt of ['ontem', '2026-12-06', 1_700_000_000]) {
      expect(issuesOf(deployNoticeSchema, { ...notice, deployedAt }).map(([path]) => path)).toEqual(
        ['deployedAt'],
      );
    }
  });

  it('descarta campos desconhecidos', () => {
    expect(deployNoticeSchema.parse({ ...notice, token: 'x', extra: 1 })).toEqual(notice);
  });
});

describe('token de ingestão', () => {
  it('o formato é envp_ mais 43 caracteres base64url', () => {
    expect(INGEST_TOKEN_PATTERN.test(`envp_${'A'.repeat(43)}`)).toBe(true);
    expect(INGEST_TOKEN_PATTERN.test(`envp_${'A'.repeat(42)}`)).toBe(false);
    expect(INGEST_TOKEN_PATTERN.test(`envp_${'A'.repeat(43)}x`)).toBe(false);
    expect(INGEST_TOKEN_PATTERN.test(`xxxx_${'A'.repeat(43)}`)).toBe(false);
  });
});

describe('respostas', () => {
  it('resultado do aviso', () => {
    const value = { id: 'a', environmentMatched: true, serviceMatched: false };
    expect(deployNoticeResultSchema.parse(value)).toEqual(value);
  });

  it('a visão da tela traz o estado do token, os avisos e os trechos, nunca o token', () => {
    const view = {
      token: {
        exists: true,
        prefix: 'envp_ab12',
        createdAt: '2026-12-06T10:00:00.000Z',
        lastUsedAt: null,
      },
      endpoint: 'https://api.acme.example/ingest/deploys',
      observations: [
        {
          id: 'o1',
          receivedAt: '2026-12-06T10:00:00.000Z',
          deployedAt: '2026-12-06T09:59:00.000Z',
          environment: 'lyra',
          service: 'api',
          branch: 'main',
          commit: null,
          environmentMatched: true,
          serviceMatched: false,
          source: 'code',
        },
      ],
      reading: {
        available: true,
        services: [
          {
            serviceId: 's1',
            name: 'api',
            repository: 'acme/atlas-server',
            status: 'error',
            reason: 'rate_limited',
            readAt: '2026-12-06T10:00:00.000Z',
          },
          {
            serviceId: 's2',
            name: 'ui',
            repository: 'acme/atlas-ui',
            status: 'pending',
            reason: null,
            readAt: null,
          },
        ],
      },
      snippets: [{ id: 'a', label: 'Plataforma A', language: 'yaml', code: 'curl ...' }],
    };
    expect(pipelineNoticeViewSchema.parse(view)).toEqual(view);
    expect(
      pipelineNoticeViewSchema.parse({
        ...view,
        token: { exists: false, prefix: null, createdAt: null, lastUsedAt: null },
      }).token.exists,
    ).toBe(false);
  });

  it('a leitura recusa um motivo que não existe e uma fonte desconhecida', () => {
    const reading = {
      available: true,
      services: [
        {
          serviceId: 's',
          name: 'api',
          repository: 'a/b',
          status: 'error',
          reason: 'inventado',
          readAt: null,
        },
      ],
    };
    expect(deployReadingSchema.safeParse(reading).success).toBe(false);
    expect(deployObservationSchema.shape.source.safeParse('manual').success).toBe(false);
  });

  describe('leitura dos tickets', () => {
    const reading = {
      available: true,
      connectionName: 'Tarefas da Acme',
      ticketCount: 3,
      status: 'ok',
      reason: null,
      readAt: '2026-12-10T12:00:00.000Z',
    };

    it('aceita lida, com falha e aguardando a primeira leitura', () => {
      expect(ticketReadingSchema.parse(reading)).toEqual(reading);
      expect(
        ticketReadingSchema.parse({ ...reading, status: 'error', reason: 'no_access' }),
      ).toEqual({
        ...reading,
        status: 'error',
        reason: 'no_access',
      });
      const pending = { ...reading, status: 'pending', readAt: null };
      expect(ticketReadingSchema.parse(pending)).toEqual(pending);
    });

    it('sem conexão de tarefas com leitura, o nome é nulo', () => {
      const unavailable = {
        available: false,
        connectionName: null,
        ticketCount: 0,
        status: 'pending',
        reason: null,
        readAt: null,
      };
      expect(ticketReadingSchema.parse(unavailable)).toEqual(unavailable);
    });

    it('recusa estado e motivo fora do vocabulário', () => {
      expect(ticketReadingSchema.safeParse({ ...reading, status: 'running' }).success).toBe(false);
      expect(ticketReadingSchema.safeParse({ ...reading, reason: 'ok' }).success).toBe(false);
      expect(ticketReadingSchema.safeParse({ ...reading, ticketCount: '3' }).success).toBe(false);
    });
  });

  it('o token novo aparece só na criação', () => {
    const created = {
      token: `envp_${'A'.repeat(43)}`,
      state: {
        exists: true,
        prefix: 'envp_AAAA',
        createdAt: '2026-12-06T10:00:00.000Z',
        lastUsedAt: null,
      },
    };
    expect(ingestTokenCreatedSchema.parse(created)).toEqual(created);
    expect(Object.keys(pipelineNoticeViewSchema.shape.token.shape)).not.toContain('token');
  });

  it('gerar token: `replace` é falso por padrão e só aceita booleano', () => {
    expect(generateIngestTokenSchema.parse({})).toEqual({ replace: false });
    expect(generateIngestTokenSchema.parse({ replace: true })).toEqual({ replace: true });
    expect(generateIngestTokenSchema.safeParse({ replace: 'sim' }).success).toBe(false);
  });
});
