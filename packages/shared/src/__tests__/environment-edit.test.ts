import { describe, expect, it } from 'vitest';
import {
  diffEnvironment,
  dropOrphanStatus,
  type EditEnvironment,
  editEnvironmentSchema,
  type EnvironmentView,
  resolveDeploys,
  SERVICE_LIMIT,
} from '../index';

const ID_WEB = '11111111-1111-4111-8111-111111111111';
const ID_API = '22222222-2222-4222-8222-222222222222';
const DATA = '2026-11-29T12:00:00.000Z';
const AGORA = new Date('2026-12-01T10:00:00.000Z');

const servico = (serviceId: string, name: string, order: number) => ({
  serviceId,
  name,
  baseBranch: 'main',
  order,
  branch: null,
  deployedAt: null,
  origin: 'manual' as const,
  detected: null,
});

// Um ambiente livre e sem nada, com dois serviços.
const antes: EnvironmentView = {
  id: 'env-1',
  slug: 'atlas',
  name: 'Atlas',
  type: 'internal',
  pipelineEnvironment: null,
  version: 2,
  status: 'livre',
  statusSince: DATA,
  usage: 'free',
  ticket: null,
  dev: null,
  devDetected: null,
  qa: null,
  services: [servico(ID_WEB, 'web', 0), servico(ID_API, 'api', 1)],
  mainServiceId: null,
  lastDeployAt: null,
  consistency: null,
  ticketNotice: null,
  reservation: null,
  reservedDeployAt: null,
  block: null,
};

// O corpo que não muda nada em `antes`.
const igual: EditEnvironment = {
  version: 2,
  usage: 'free',
  ticket: { key: null, title: null, status: null, linked: false },
  devName: null,
  qaName: null,
  services: [
    { serviceId: ID_WEB, branch: null, deployedAt: null },
    { serviceId: ID_API, branch: null, deployedAt: null },
  ],
};

const comBranches: EnvironmentView = {
  ...antes,
  services: [
    { ...antes.services[0]!, branch: 'feat/atl-1', deployedAt: DATA },
    { ...antes.services[1]!, branch: 'main', deployedAt: DATA },
  ],
};

const corpoComBranches: EditEnvironment = {
  ...igual,
  services: [
    { serviceId: ID_WEB, branch: 'feat/atl-1', deployedAt: DATA },
    { serviceId: ID_API, branch: 'main', deployedAt: DATA },
  ],
};

describe('editEnvironmentSchema', () => {
  const completo = {
    version: 3,
    usage: 'in_use',
    ticket: { key: 'ATL-12', title: 'Filtros', status: 'Em andamento', linked: false },
    devName: 'Dev Acme',
    qaName: 'QA Acme',
    services: [{ serviceId: ID_WEB, branch: 'feat/atl-12', deployedAt: DATA }],
  };

  it('aceita o corpo completo', () => {
    expect(editEnvironmentSchema.parse(completo)).toEqual(completo);
  });

  it('apara chave, título, Dev e QA e transforma vazio em null', () => {
    const corpo = editEnvironmentSchema.parse({
      ...completo,
      ticket: { key: '  ', title: ' ', status: '' },
      devName: '   ',
      qaName: '',
      services: [{ serviceId: ID_WEB, branch: '  ', deployedAt: null }],
    });
    expect(corpo.ticket).toEqual({ key: null, title: null, status: null, linked: false });
    expect(corpo.devName).toBeNull();
    expect(corpo.qaName).toBeNull();
    expect(corpo.services[0]!.branch).toBeNull();
  });

  it('mantém a caixa digitada', () => {
    const corpo = editEnvironmentSchema.parse({
      ...completo,
      ticket: { key: '  ac-12 ', title: null, status: null },
      devName: ' Maria da Silva ',
      services: [{ serviceId: ID_WEB, branch: ' feat/AC-12-x ', deployedAt: null }],
    });
    expect(corpo.ticket.key).toBe('ac-12');
    expect(corpo.devName).toBe('Maria da Silva');
    expect(corpo.services[0]!.branch).toBe('feat/AC-12-x');
  });

  it('recusa mais de 50 serviços', () => {
    const muitos = Array.from({ length: SERVICE_LIMIT + 1 }, (_, i) => ({
      serviceId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      branch: null,
      deployedAt: null,
    }));
    expect(editEnvironmentSchema.safeParse({ ...completo, services: muitos }).success).toBe(false);
  });

  it.each([
    ['serviceId repetido', { services: [completo.services[0], completo.services[0]] }],
    [
      'serviceId que não é guid',
      { services: [{ serviceId: 'x', branch: null, deployedAt: null }] },
    ],
    [
      'data sem fuso',
      { services: [{ serviceId: ID_WEB, branch: 'a', deployedAt: '2026-11-29T12:00:00' }] },
    ],
    ['chave acima do limite', { ticket: { key: 'a'.repeat(41), title: null, status: null } }],
    ['título acima do limite', { ticket: { key: null, title: 'a'.repeat(201), status: null } }],
    ['Dev acima do limite', { devName: 'a'.repeat(81) }],
    [
      'branch acima do limite',
      { services: [{ serviceId: ID_WEB, branch: 'a'.repeat(201), deployedAt: null }] },
    ],
    ['caractere de controle', { qaName: 'Maria\u0000' }],
    ['uso desconhecido', { usage: 'reserved' }],
  ])('recusa %s', (_nome, parte) => {
    expect(editEnvironmentSchema.safeParse({ ...completo, ...parte }).success).toBe(false);
  });

  it('version é obrigatória', () => {
    const semVersao: Record<string, unknown> = { ...completo };
    delete semVersao.version;
    expect(editEnvironmentSchema.safeParse(semVersao).success).toBe(false);
    expect(editEnvironmentSchema.safeParse({ ...completo, version: -1 }).success).toBe(false);
    expect(editEnvironmentSchema.safeParse({ ...completo, version: 1.5 }).success).toBe(false);
  });
});

describe('diffEnvironment', () => {
  it('sem mudança devolve []', () => {
    expect(diffEnvironment(antes, igual)).toEqual([]);
    expect(diffEnvironment(comBranches, corpoComBranches)).toEqual([]);
  });

  it('vazio e null são iguais', () => {
    const comVazios: EnvironmentView = {
      ...antes,
      ticket: { key: null, title: '', status: null, origin: 'manual' },
      dev: { name: '', origin: 'manual' },
    };
    expect(diffEnvironment(comVazios, igual)).toEqual([]);
    expect(
      diffEnvironment(antes, {
        ...igual,
        devName: '',
        services: [{ serviceId: ID_WEB, branch: '', deployedAt: null }],
      }),
    ).toEqual([]);
  });

  it('mudar o uso gera uma mudança com free/in_use', () => {
    expect(diffEnvironment(antes, { ...igual, usage: 'in_use' })).toEqual([
      { field: 'usage', from: 'free', to: 'in_use' },
    ]);
  });

  it('mudança de branch traz o nome do serviço', () => {
    expect(
      diffEnvironment(comBranches, {
        ...corpoComBranches,
        services: [
          { serviceId: ID_WEB, branch: 'feat/atl-1', deployedAt: DATA },
          { serviceId: ID_API, branch: 'feat/atl-2', deployedAt: DATA },
        ],
      }),
    ).toEqual([{ field: 'branch', service: 'api', from: 'main', to: 'feat/atl-2' }]);
  });

  it('mesma data em texto diferente (…Z e …000Z) não é mudança', () => {
    expect(
      diffEnvironment(comBranches, {
        ...corpoComBranches,
        services: [
          { serviceId: ID_WEB, branch: 'feat/atl-1', deployedAt: '2026-11-29T12:00:00Z' },
          { serviceId: ID_API, branch: 'main', deployedAt: DATA },
        ],
      }),
    ).toEqual([]);
  });

  it('data nova entra em ISO UTC', () => {
    expect(
      diffEnvironment(comBranches, {
        ...corpoComBranches,
        services: [
          { serviceId: ID_WEB, branch: 'feat/atl-1', deployedAt: '2026-11-30T12:00:00Z' },
          { serviceId: ID_API, branch: 'main', deployedAt: DATA },
        ],
      }),
    ).toEqual([
      { field: 'deployedAt', service: 'web', from: DATA, to: '2026-11-30T12:00:00.000Z' },
    ]);
  });

  it('a ordem é uso, ticket, Dev, QA e serviços na ordem do projeto', () => {
    const campos = diffEnvironment(antes, {
      version: 2,
      usage: 'in_use',
      ticket: { key: 'ATL-1', title: 'T', status: 'S', linked: false },
      devName: 'D',
      qaName: 'Q',
      // Enviados fora da ordem do projeto.
      services: [
        { serviceId: ID_API, branch: 'b-api', deployedAt: DATA },
        { serviceId: ID_WEB, branch: 'b-web', deployedAt: DATA },
      ],
    }).map((mudanca) => [mudanca.field, mudanca.service]);
    expect(campos).toEqual([
      ['usage', undefined],
      ['ticketKey', undefined],
      ['ticketTitle', undefined],
      ['ticketStatus', undefined],
      ['dev', undefined],
      ['qa', undefined],
      ['branch', 'web'],
      ['deployedAt', 'web'],
      ['branch', 'api'],
      ['deployedAt', 'api'],
    ]);
  });

  it('o texto mantém a caixa', () => {
    expect(diffEnvironment(antes, { ...igual, devName: 'maria da Silva' })).toEqual([
      { field: 'dev', from: null, to: 'maria da Silva' },
    ]);
  });

  it('serviço de fora é ignorado', () => {
    expect(
      diffEnvironment(antes, {
        ...igual,
        services: [
          ...igual.services,
          { serviceId: '33333333-3333-4333-8333-333333333333', branch: 'x', deployedAt: null },
        ],
      }),
    ).toEqual([]);
  });
});

describe('resolveDeploys', () => {
  const comWeb = (branch: string | null, deployedAt: string | null): EditEnvironment => ({
    ...corpoComBranches,
    services: [
      { serviceId: ID_WEB, branch, deployedAt },
      { serviceId: ID_API, branch: 'main', deployedAt: DATA },
    ],
  });
  const web = (corpo: EditEnvironment) => corpo.services[0]!;

  it('branch trocada com a mesma data assume agora', () => {
    expect(web(resolveDeploys(comBranches, comWeb('feat/atl-2', DATA), AGORA)).deployedAt).toBe(
      AGORA.toISOString(),
    );
  });

  it('branch nova sem data assume agora', () => {
    expect(web(resolveDeploys(antes, comWeb('feat/atl-2', null), AGORA)).deployedAt).toBe(
      AGORA.toISOString(),
    );
  });

  it('branch trocada com data nova mantém a data', () => {
    const nova = '2026-11-30T08:00:00.000Z';
    expect(web(resolveDeploys(comBranches, comWeb('feat/atl-2', nova), AGORA)).deployedAt).toBe(
      nova,
    );
  });

  it('só a data mudou: vale a enviada', () => {
    const nova = '2026-11-30T08:00:00.000Z';
    expect(web(resolveDeploys(comBranches, comWeb('feat/atl-1', nova), AGORA)).deployedAt).toBe(
      nova,
    );
  });

  it('branch apagada zera a data, mesmo enviada', () => {
    expect(web(resolveDeploys(comBranches, comWeb(null, DATA), AGORA)).deployedAt).toBeNull();
  });

  it('branch igual com data igual não muda', () => {
    expect(resolveDeploys(comBranches, corpoComBranches, AGORA)).toEqual(corpoComBranches);
  });

  it('o mesmo instante em outro texto também conta como a mesma data', () => {
    expect(
      web(resolveDeploys(comBranches, comWeb('feat/atl-2', '2026-11-29T12:00:00Z'), AGORA))
        .deployedAt,
    ).toBe(AGORA.toISOString());
  });
});

describe('dropOrphanStatus', () => {
  const comTicket = (key: string | null, title: string | null): EnvironmentView => ({
    ...antes,
    ticket: { key, title, status: 'Em revisão', origin: 'manual' },
  });
  const enviado = (key: string | null, title: string | null): EditEnvironment => ({
    ...igual,
    ticket: { key, title, status: 'Em revisão', linked: false },
  });
  const status = (before: EnvironmentView, input: EditEnvironment) =>
    dropOrphanStatus(before, input).ticket.status;

  it.each([
    ['chave e título', 'AC-1', 'Frete'],
    ['só a chave', 'AC-1', null],
    ['só o título', null, 'Frete'],
  ])('apagar o ticket (%s) leva o status junto', (_nome, key, title) => {
    expect(status(comTicket(key, title), enviado(null, null))).toBeNull();
  });

  it('com chave ou título o status fica', () => {
    expect(status(comTicket('AC-1', 'Frete'), enviado('AC-1', null))).toBe('Em revisão');
    expect(status(comTicket('AC-1', 'Frete'), enviado(null, 'Frete'))).toBe('Em revisão');
  });

  it('status digitado sozinho, num ambiente sem ticket, fica', () => {
    expect(status(antes, enviado(null, null))).toBe('Em revisão');
    expect(status(comTicket(null, null), enviado(null, null))).toBe('Em revisão');
  });
});
