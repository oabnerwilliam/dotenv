import { describe, expect, it } from 'vitest';
import { boardSchema, environmentViewSchema, type EnvironmentView } from '../index';

const DATA = '2026-11-29T12:00:00.000Z';

// Um ambiente recém-criado: sem ticket, pessoas, branches, reserva nem bloqueio.
const vazio: EnvironmentView = {
  id: 'env-1',
  slug: 'atlas',
  name: 'Atlas',
  type: 'internal',
  pipelineEnvironment: null,
  version: 0,
  status: 'livre',
  statusSince: DATA,
  usage: 'free',
  ticket: null,
  dev: null,
  devDetected: null,
  qa: null,
  services: [
    {
      serviceId: 'srv-1',
      name: 'web',
      baseBranch: 'main',
      order: 0,
      branch: null,
      deployedAt: null,
      origin: 'manual',
      detected: null,
    },
  ],
  mainServiceId: null,
  lastDeployAt: null,
  consistency: null,
  ticketNotice: null,
  reservation: null,
  reservedDeployAt: null,
  block: null,
};

const pessoa = { userId: 'user-1', name: 'Pessoa Acme', avatarUrl: null };

const cheio: EnvironmentView = {
  ...vazio,
  pipelineEnvironment: 'homolog-atlas',
  version: 3,
  status: 'bloqueado',
  usage: 'in_use',
  ticket: { key: 'ATL-12', title: 'Filtros', status: null, origin: 'manual' },
  dev: { name: 'Dev Acme', origin: 'manual' },
  qa: { name: 'QA Acme', origin: 'manual' },
  services: [
    {
      ...vazio.services[0]!,
      branch: 'feat/atl-12',
      deployedAt: DATA,
      detected: { branch: 'feat/atl-13', deployedAt: DATA, origin: 'pipeline' },
    },
  ],
  mainServiceId: 'srv-1',
  lastDeployAt: DATA,
  consistency: { total: 1, alinhados: 1, divergentes: [] },
  ticketNotice: { kind: 'other', tickets: [{ key: 'ACME-2', services: ['web'] }] },
  reservation: { id: 'res-1', by: pessoa, expiresAt: null, note: null, createdAt: DATA },
  block: {
    id: 'blk-1',
    by: pessoa,
    reason: 'infra',
    description: 'Troca do banco.',
    forecast: null,
    createdAt: DATA,
  },
};

// Os lugares do contrato que levam status, origem ou data, cada um com um valor errado.
const invalidos: [string, object][] = [
  ['status', { status: 'ocupado' }],
  ['uso', { usage: 'livre' }],
  ['tipo', { type: 'outro' }],
  ['origem do ticket', { ticket: { ...cheio.ticket, origin: 'slack' } }],
  ['origem do Dev', { dev: { name: 'Dev Acme', origin: 'slack' } }],
  ['origem do QA', { qa: { name: 'QA Acme' } }],
  ['origem do serviço', { services: [{ ...cheio.services[0], origin: null }] }],
  ['statusSince nulo', { statusSince: null }],
  ['statusSince sem hora', { statusSince: '2026-11-29' }],
  ['data de deploy', { services: [{ ...cheio.services[0], deployedAt: 'ontem' }] }],
  [
    'origem do detectado',
    { services: [{ ...cheio.services[0], detected: { ...cheio.services[0]!.detected, origin: 'manual' } }] },
  ],
  ['último deploy', { lastDeployAt: '29/11/2026' }],
  ['vencimento da reserva', { reservation: { ...cheio.reservation, expiresAt: '' } }],
  ['criação da reserva', { reservation: { ...cheio.reservation, createdAt: null } }],
  ['previsão do bloqueio', { block: { ...cheio.block, forecast: 'amanhã' } }],
  ['criação do bloqueio', { block: { ...cheio.block, createdAt: 0 } }],
  ['versão quebrada', { version: 1.5 }],
];

describe('contrato do board', () => {
  it('aceita um ambiente sem ticket, pessoas, branches, reserva e bloqueio', () => {
    expect(environmentViewSchema.parse(vazio)).toEqual(vazio);
  });

  it('aceita um ambiente com tudo preenchido', () => {
    expect(environmentViewSchema.parse(cheio)).toEqual(cheio);
  });

  it('aceita o board vazio e com ambientes', () => {
    for (const environments of [[], [vazio, cheio]]) {
      const board = { environments, generatedAt: DATA };

      expect(boardSchema.parse(board)).toEqual(board);
    }
  });

  it.each(invalidos)('recusa status, origem e data inválidos: %s', (_campo, errado) => {
    expect(environmentViewSchema.safeParse({ ...cheio, ...errado }).success).toBe(false);
  });

  it('recusa a hora do board inválida', () => {
    expect(boardSchema.safeParse({ environments: [], generatedAt: 'agora' }).success).toBe(false);
  });

  it('descarta campos a mais', () => {
    const extra = { segredo: 'x' };
    const resposta = {
      ...extra,
      generatedAt: DATA,
      environments: [
        {
          ...cheio,
          ...extra,
          ticket: { ...cheio.ticket, ...extra },
          dev: { ...cheio.dev, ...extra },
          qa: { ...cheio.qa, ...extra },
          services: [{ ...cheio.services[0], ...extra }],
          consistency: { ...cheio.consistency, principal: 'web' },
          reservation: {
            ...cheio.reservation,
            ...extra,
            by: { ...pessoa, email: 'a@acme.example' },
          },
          block: { ...cheio.block, ...extra, by: { ...pessoa, ...extra } },
        },
      ],
    };

    expect(boardSchema.parse(resposta)).toStrictEqual({
      environments: [cheio],
      generatedAt: DATA,
    });
  });
});
