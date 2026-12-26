import {
  apiErrorSchema,
  deployReadingSchema,
  ingestTokenCreatedSchema,
  observationPageSchema,
  pipelineNoticeViewSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProviderRegistry } from '../src/adapters/registry';
import type { DeploymentInfo } from '../src/adapters/types';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { DeployReaderService } from '../src/deploy-reader/deploy-reader.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeDeployments, fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const MINUTE = 60_000;
const START = new Date('2026-12-06T12:00:00.000Z');
const SHA = 'a'.repeat(40);

const deploy = (id: number, extra: Partial<DeploymentInfo> = {}): DeploymentInfo => ({
  externalId: String(id),
  environment: 'lyra',
  branch: 'feat/ACME-12-login',
  commit: SHA,
  deployedAt: '2026-12-06T11:30:00.000Z',
  ...extra,
});

describe('leitura de deploys da plataforma de código', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let reader: DeployReaderService;
  let teams: Teams;
  let now = START;
  const clock: Clock = { now: () => now };
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeAll(async () => {
    // Cinco minutos: dá sentido a "ainda não é hora". O temporizador é desligado ao fechar a app.
    process.env.CODE_SYNC_INTERVAL_SECONDS = '300';
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(createIdentityStub())
        .overrideProvider(ProviderRegistry)
        .useValue(new ProviderRegistry(fakeProviders))
        .overrideProvider(BASE_URL_RESOLVER)
        .useValue(async () => ['203.0.113.10'])
        .overrideProvider(CLOCK)
        .useValue(clock),
    );
    prisma = app.get(PrismaService);
    reader = app.get(DeployReaderService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    now = START;
    fakeDeployments.byRepository = {};
    fakeDeployments.byToken = {};
    fakeDeployments.calls = [];
    fakeDeployments.duringRead = null;
  });

  afterAll(async () => {
    process.env.CODE_SYNC_INTERVAL_SECONDS = '0';
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const slug = () => teams.a.project.slug;

  // A conexão nasce pela API, como na vida real: o token fica cifrado e só o servidor o abre.
  async function connect(token = 'valido', team: Teams['a'] = teams.a) {
    const created = await send(team.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código da equipe',
      baseUrl: null,
      token,
    });
    expect(created.status).toBe(201);
    const chosen = await send(team.admin, 'put', `/projects/${team.project.slug}/connections`, {
      codeConnectionId: created.body.id,
      trackerConnectionId: null,
    });
    expect(chosen.status).toBe(200);
  }

  const addService = (name: string, repository: string | null, order = 0) =>
    prisma.service.create({
      data: {
        projectId: teams.a.project.id,
        name,
        repositoryExternalId: repository,
        baseBranch: 'main',
        order,
      },
    });
  const addEnvironment = (name: string) =>
    prisma.environment.create({
      data: { projectId: teams.a.project.id, name, slug: name, type: 'internal' },
    });
  const observations = () => prisma.deployObservation.findMany({ orderBy: { deployedAt: 'asc' } });
  const stateOf = (id: string) => prisma.service.findUniqueOrThrow({ where: { id } });

  describe('status automático: só deploy fora da base marca o ambiente "em uso"', () => {
    const since = new Date('2026-12-01T00:00:00.000Z');
    const setup = async () => {
      await connect();
      const lyra = await prisma.environment.create({
        data: {
          projectId: teams.a.project.id,
          name: 'lyra',
          slug: 'lyra',
          type: 'internal',
          usageSince: since,
        },
      });
      await addService('api', 'acme/atlas-server', 0);
      await addService('web', 'acme/atlas-web', 1);
      return lyra;
    };
    const reload = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });

    it('só a base deployada: o ambiente continua livre, com a branch e a data gravadas', async () => {
      const lyra = await setup();
      fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1, { branch: 'main' })];

      await reader.readDue();

      expect(await reload(lyra.id)).toMatchObject({ usage: 'free', usageOrigin: 'manual' });
      const rows = await prisma.environmentService.findMany({ where: { environmentId: lyra.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        branch: 'main',
        deployedAt: new Date('2026-12-06T11:30:00.000Z'),
      });
    });

    it('o mesmo serviço com feature e depois a base na mesma rodada: vale o último, o ambiente continua livre', async () => {
      const lyra = await setup();
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:20:00.000Z' }),
        deploy(2, { branch: 'main', deployedAt: '2026-12-06T11:40:00.000Z' }),
      ];

      await reader.readDue();

      expect(await reload(lyra.id)).toMatchObject({ usage: 'free', usageOrigin: 'manual' });
      // A feature foi aplicada e depois substituída pela base, não ignorada.
      const [row] = await prisma.environmentService.findMany({ where: { environmentId: lyra.id } });
      expect(row).toMatchObject({
        branch: 'main',
        deployedAt: new Date('2026-12-06T11:40:00.000Z'),
      });
      expect(await prisma.event.count({ where: { environmentId: lyra.id } })).toBe(2);
    });

    it('um serviço na base e outro em feature na mesma rodada: "em uso", com a hora do deploy da feature', async () => {
      const lyra = await setup();
      // A base é a mais nova: a origem e a data gravadas são as do deploy da feature.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { branch: 'main', deployedAt: '2026-12-06T11:50:00.000Z' }),
      ];
      fakeDeployments.byRepository['acme/atlas-web'] = [
        deploy(2, { deployedAt: '2026-12-06T11:30:00.000Z' }),
      ];

      await reader.readDue();

      expect(await reload(lyra.id)).toMatchObject({
        usage: 'in_use',
        usageOrigin: 'code',
        usageSince: new Date('2026-12-06T11:30:00.000Z'),
      });
    });
  });

  it('guarda o deploy como observação, ligada ao ambiente e ao serviço cadastrados', async () => {
    await connect();
    const lyra = await addEnvironment('lyra');
    const api = await addService('api', 'acme/atlas-server');
    fakeDeployments.byRepository['acme/atlas-server'] = [
      deploy(1),
      deploy(2, { environment: 'hydra' }),
    ];

    expect(await reader.readDue()).toBe(1);

    const saved = await observations();
    expect(saved).toHaveLength(2);
    expect(saved.find((row) => row.environmentName === 'lyra')).toMatchObject({
      source: 'code',
      serviceId: api.id,
      environmentId: lyra.id,
      serviceName: 'api',
      branch: 'feat/ACME-12-login',
      commit: SHA,
      teamId: teams.a.team.id,
    });
    // Ambiente que o .env não conhece: guardado, sem correspondência.
    expect(saved.find((row) => row.environmentName === 'hydra')?.environmentId).toBeNull();
    expect(await stateOf(api.id)).toMatchObject({
      deploysTriedAt: START,
      deploysSyncedAt: START,
      deploysError: null,
      deploysClaimUntil: null,
    });
  });

  it('a primeira leitura vai até 7 dias atrás; as seguintes, desde uma hora antes da última', async () => {
    await connect();
    await addService('api', 'acme/atlas-server');
    await reader.readDue();
    expect(fakeDeployments.calls[0]!.since).toEqual(
      new Date(START.getTime() - 7 * 24 * 60 * MINUTE),
    );

    advance(6 * MINUTE);
    await reader.readDue();
    expect(fakeDeployments.calls[1]!.since).toEqual(new Date(START.getTime() - 60 * MINUTE));
  });

  it('só lê quando passou o intervalo, e não repete a observação', async () => {
    await connect();
    await addService('api', 'acme/atlas-server');
    fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];

    expect(await reader.readDue()).toBe(1);
    advance(4 * MINUTE);
    expect(await reader.readDue()).toBe(0);
    advance(2 * MINUTE);
    expect(await reader.readDue()).toBe(1);
    expect(await observations()).toHaveLength(1);
  });

  it('serviço sem repositório, projeto sem conexão e projeto arquivado não são lidos', async () => {
    await addService('ui', 'acme/atlas-ui', 0);
    expect(await reader.readDue()).toBe(0); // sem conexão

    await connect();
    await addService('docs', null, 1);
    await prisma.project.update({ where: { id: teams.a.project.id }, data: { archivedAt: START } });
    expect(await reader.readDue()).toBe(0);

    await prisma.project.update({ where: { id: teams.a.project.id }, data: { archivedAt: null } });
    expect(await reader.readDue()).toBe(1); // só o `ui`
  });

  it('plataforma sem leitura (cadastro apenas) não é consultada', async () => {
    const created = await send(teams.a.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_sem_adaptador',
      name: 'Sem adaptador',
      baseUrl: null,
      token: 'valido',
    });
    await send(teams.a.admin, 'put', `/projects/${slug()}/connections`, {
      codeConnectionId: created.body.id,
      trackerConnectionId: null,
    });
    await addService('api', 'acme/atlas-server');
    expect(await reader.readDue()).toBe(0);
    const reading = (await send(teams.a.member, 'get', `/projects/${slug()}/pipeline-notice`)).body
      .reading;
    expect(reading).toEqual({ available: false, services: [] });
  });

  it.each([
    ['invalido', 'invalid_credential'],
    ['sem-acesso', 'no_access'],
    ['limite', 'rate_limited'],
    ['fora-do-ar', 'unavailable'],
  ])(
    'falha "%s": guarda o motivo, não avança o ponto de leitura e não grava nada',
    async (token, reason) => {
      await connect(token);
      const api = await addService('api', 'acme/atlas-server');
      await prisma.service.update({
        where: { id: api.id },
        data: { deploysSyncedAt: new Date(START.getTime() - 10 * MINUTE) },
      });

      await reader.readDue();

      expect(await stateOf(api.id)).toMatchObject({
        deploysTriedAt: START,
        deploysSyncedAt: new Date(START.getTime() - 10 * MINUTE),
        deploysError: reason,
        deploysClaimUntil: null,
      });
      expect(await observations()).toHaveLength(0);
      const view = (await send(teams.a.member, 'get', `/projects/${slug()}/pipeline-notice`)).body;
      expect(view.reading.services[0]).toMatchObject({ status: 'error', reason });
      // Só os campos do contrato: nada do texto da plataforma nem da conexão.
      expect(Object.keys(view.reading.services[0]).sort()).toEqual([
        'name',
        'readAt',
        'reason',
        'repository',
        'serviceId',
        'status',
      ]);
    },
  );

  it('uma falha num serviço não impede a leitura dos outros', async () => {
    await connect();
    await addService('api', 'acme/atlas-server', 0);
    const ui = await addService('ui', 'acme/atlas-ui', 1);
    fakeDeployments.byRepository['acme/atlas-ui'] = [deploy(7)];
    const original = fakeProviders[0]!.adapter as {
      listDeployments: (...args: never[]) => Promise<DeploymentInfo[]>;
    };
    const real = original.listDeployments;
    original.listDeployments = async (...args) => {
      if ((args as unknown as [unknown, string])[1] === 'acme/atlas-server')
        throw new Error('boom');
      return real(...args);
    };
    try {
      await reader.readDue();
    } finally {
      original.listDeployments = real;
    }
    expect((await observations()).map((row) => row.serviceId)).toEqual([ui.id]);
    const view = deployReadingSchema.parse(
      (await send(teams.a.member, 'get', `/projects/${slug()}/pipeline-notice`)).body.reading,
    );
    expect(view.services.map((service) => service.status)).toEqual(['error', 'ok']);
  });

  it('duas leituras ao mesmo tempo não leem o mesmo serviço duas vezes (reserva no banco)', async () => {
    await connect();
    await addService('api', 'acme/atlas-server');
    fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];
    const [first, second] = await Promise.all([reader.readDue(), reader.readDue()]);
    expect(first + second).toBe(1);
    expect(fakeDeployments.calls).toHaveLength(1);
  });

  it('serviço reservado por outra instância é pulado, até a reserva vencer', async () => {
    await connect();
    const api = await addService('api', 'acme/atlas-server');
    // A reserva vale pela hora do banco, não pelo relógio falso: "ainda vale" é daqui a pouco, no
    // tempo real; "venceu" é uma data passada para os dois relógios.
    await prisma.service.update({
      where: { id: api.id },
      data: { deploysClaimUntil: new Date(Date.now() + 2 * MINUTE) },
    });
    expect(await reader.readDue()).toBe(0);
    await prisma.service.update({
      where: { id: api.id },
      data: { deploysClaimUntil: new Date(START.getTime() - MINUTE) },
    });
    expect(await reader.readDue()).toBe(1);
  });

  it('o banco decide a reserva: relógio da instância adiantado passa no pré-filtro, mas não reserva', async () => {
    await connect();
    const api = await addService('api', 'acme/atlas-server');
    fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];
    await prisma.service.update({
      where: { id: api.id },
      data: { deploysClaimUntil: new Date(Date.now() + 2 * MINUTE) },
    });
    // Um ano à frente: para esta instância a reserva já venceu, para o banco ainda vale.
    advance(365 * 24 * 60 * MINUTE);
    expect(await reader.readDue()).toBe(0);
    expect(fakeDeployments.calls).toHaveLength(0);
  });

  describe('o mesmo deploy contado pelo aviso do pipeline e pela plataforma', () => {
    async function ingestToken(): Promise<string> {
      const res = await send(teams.a.admin, 'post', `/projects/${slug()}/pipeline-notice/token`, {
        replace: true,
      });
      return ingestTokenCreatedSchema.parse(res.body).token;
    }
    const notify = (token: string) =>
      request(app.getHttpServer())
        .post('/ingest/deploys')
        .set('Authorization', `Bearer ${token}`)
        .send({ environment: 'LYRA', service: 'api', branch: 'feat/ACME-12-login', commit: SHA });

    it('o aviso que já chegou vale: a leitura não repete', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      expect((await notify(await ingestToken())).status).toBe(202);
      // O deploy terminou logo antes do aviso (que vale o minuto do recebimento, 12:00): a segundos
      // um do outro, é o mesmo deploy.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:59:30.000Z' }),
        deploy(2, { environment: 'hydra' }),
      ];

      await reader.readDue();

      const saved = await observations();
      expect(saved.map((row) => [row.source, row.environmentName])).toEqual(
        expect.arrayContaining([
          ['pipeline', 'LYRA'],
          ['code', 'hydra'],
        ]),
      );
      expect(saved).toHaveLength(2);
    });

    it('commit abreviado no aviso casa com o commit inteiro da plataforma, em qualquer ordem', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      const token = await ingestToken();
      const notifyShort = () =>
        request(app.getHttpServer())
          .post('/ingest/deploys')
          .set('Authorization', `Bearer ${token}`)
          .send({
            environment: 'lyra',
            service: 'api',
            branch: 'feat/ACME-12-login',
            commit: SHA.slice(0, 7),
          });
      // A segundos do aviso (12:00): o mesmo deploy, nas duas ordens.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:59:30.000Z' }),
      ];

      // Aviso primeiro, leitura depois.
      expect((await notifyShort()).status).toBe(202);
      await reader.readDue();
      expect((await observations()).map((row) => row.source)).toEqual(['pipeline']);

      // Leitura primeiro, aviso depois.
      await prisma.deployObservation.deleteMany();
      await prisma.service.updateMany({ data: { deploysTriedAt: null } });
      await reader.readDue();
      expect((await observations()).map((row) => row.source)).toEqual(['code']);
      expect((await notifyShort()).status).toBe(202);
      expect((await observations()).map((row) => row.source)).toEqual(['pipeline']);
    });

    it('o aviso que chega depois substitui a leitura, também no ambiente', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      const api = await addService('api', 'acme/atlas-server');
      // O deploy termina logo antes do aviso (o do pipeline vale o minuto do recebimento, 12:00):
      // a poucos segundos um do outro, são o mesmo deploy.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:59:30.000Z' }),
      ];
      await reader.readDue();
      expect(await observations()).toHaveLength(1);

      expect((await notify(await ingestToken())).status).toBe(202);

      const saved = await observations();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ source: 'pipeline' });
      expect(
        await prisma.environmentService.findUniqueOrThrow({
          where: { environmentId_serviceId: { environmentId: lyra.id, serviceId: api.id } },
        }),
      ).toMatchObject({
        branchOrigin: 'pipeline',
        detectedOrigin: 'pipeline',
        // A data continua a do deploy: o aviso sem hora não é um deploy novo.
        deployedAt: new Date('2026-12-06T11:59:30.000Z'),
      });
      // O mesmo deploy, contado duas vezes, vale um evento só.
      expect(await prisma.event.count()).toBe(1);
    });

    it('aviso primeiro, leitura depois: o ambiente fica com o aviso e um evento só', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      const api = await addService('api', 'acme/atlas-server');
      expect((await notify(await ingestToken())).status).toBe(202);
      // A plataforma chama o ambiente de outro jeito: a leitura não reconhece o aviso como gêmeo,
      // mas o commit é o mesmo, e a hora dela é posterior.
      await prisma.environment.update({
        where: { id: lyra.id },
        data: { pipelineEnvironment: 'lyra-hml' },
      });
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { environment: 'lyra-hml', deployedAt: '2026-12-06T12:00:20.000Z' }),
      ];
      await reader.readDue();
      expect(
        await prisma.environmentService.findUniqueOrThrow({
          where: { environmentId_serviceId: { environmentId: lyra.id, serviceId: api.id } },
        }),
      ).toMatchObject({ branchOrigin: 'pipeline', detectedOrigin: 'pipeline' });
      expect(await prisma.event.count()).toBe(1);
    });

    it('leitura e aviso do mesmo deploy, a segundos um do outro: um evento só, sem reabrir o ambiente liberado', async () => {
      await connect();
      const lyra = await prisma.environment.create({
        data: {
          projectId: teams.a.project.id,
          name: 'lyra',
          slug: 'lyra',
          type: 'internal',
          usageSince: new Date('2026-12-01T00:00:00.000Z'),
        },
      });
      await addService('api', 'acme/atlas-server');
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:59:20.000Z' }),
      ];
      await reader.readDue();
      expect(await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } })).toMatchObject({
        usage: 'in_use',
        usageOrigin: 'code',
      });

      // A pessoa libera o ambiente depois da leitura (11:59:50); o aviso do mesmo deploy chega a
      // seguir e vale o minuto do recebimento (12:00:00), posterior a quando ficou livre. Só a
      // regra do "mesmo deploy" o impede de reabrir o ambiente.
      await prisma.environment.update({
        where: { id: lyra.id },
        data: {
          usage: 'free',
          usageSince: new Date('2026-12-06T11:59:50.000Z'),
          usageOrigin: 'manual',
        },
      });
      expect((await notify(await ingestToken())).status).toBe(202);

      expect(await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } })).toMatchObject({
        usage: 'free',
        usageOrigin: 'manual',
      });
      expect(await prisma.event.count()).toBe(1);
    });

    it('redeploy lido da plataforma (mesmo commit, deployment novo): deploy novo, com evento e versão', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      const api = await addService('api', 'acme/atlas-server');
      fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];
      await reader.readDue();
      expect(await prisma.event.count()).toBe(1);
      const version = (await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } }))
        .version;

      // Outro deployment do mesmo commit, mais tarde: o deploy foi refeito.
      advance(10 * MINUTE);
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, { deployedAt: '2026-12-06T12:05:00.000Z' }),
        deploy(1),
      ];
      await reader.readDue();

      expect(await prisma.event.count()).toBe(2);
      expect((await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } })).version).toBe(
        version + 1,
      );
      expect(
        await prisma.environmentService.findUniqueOrThrow({
          where: { environmentId_serviceId: { environmentId: lyra.id, serviceId: api.id } },
        }),
      ).toMatchObject({ deployedAt: new Date('2026-12-06T12:05:00.000Z'), branchOrigin: 'code' });
      expect(await observations()).toHaveLength(2);
    });

    it('redeploy lido da plataforma depois de um aviso do mesmo commit: deploy novo, não o mesmo deploy', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      const api = await addService('api', 'acme/atlas-server');
      // O deploy anterior veio pelo aviso (12:00).
      expect((await notify(await ingestToken())).status).toBe(202);
      expect(await prisma.event.count()).toBe(1);
      const version = (await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } }))
        .version;

      // Dez minutos depois, o mesmo commit é deployado de novo, desta vez só pela plataforma (o
      // workflow sem o aviso). Está bem fora da janela do aviso: não é o mesmo deploy.
      advance(10 * MINUTE);
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, { deployedAt: '2026-12-06T12:09:30.000Z' }),
      ];
      await reader.readDue();

      expect((await observations()).map((row) => row.source)).toEqual(['pipeline', 'code']);
      expect(await prisma.event.count()).toBe(2);
      expect((await prisma.environment.findUniqueOrThrow({ where: { id: lyra.id } })).version).toBe(
        version + 1,
      );
      expect(
        await prisma.environmentService.findUniqueOrThrow({
          where: { environmentId_serviceId: { environmentId: lyra.id, serviceId: api.id } },
        }),
      ).toMatchObject({ deployedAt: new Date('2026-12-06T12:09:30.000Z') });
    });

    it('o aviso só substitui a leitura do mesmo deploy, não a de um redeploy antigo do mesmo commit', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      // Duas leituras do mesmo commit e ambiente, uma hora uma da outra: dois deploys.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, { deployedAt: '2026-12-06T11:59:30.000Z' }),
        deploy(1, { deployedAt: '2026-12-06T11:00:00.000Z' }),
      ];
      await reader.readDue();
      expect(await observations()).toHaveLength(2);

      // O aviso (12:00) é do deploy das 11:59:30; o das 11:00 não é gêmeo dele e fica.
      expect((await notify(await ingestToken())).status).toBe(202);

      expect(
        (await observations()).map((row) => [row.source, row.deployedAt.toISOString()]),
      ).toEqual([
        ['code', '2026-12-06T11:00:00.000Z'],
        ['pipeline', '2026-12-06T12:00:00.000Z'],
      ]);
    });

    it('fronteira da janela, leitura depois do aviso: 5 min exatos ainda são o mesmo deploy; 1 s a mais, deploy novo', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      // O aviso vale 12:00 (o minuto do recebimento).
      expect((await notify(await ingestToken())).status).toBe(202);

      advance(10 * MINUTE);
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, { deployedAt: '2026-12-06T12:05:01.000Z' }),
        deploy(1, { deployedAt: '2026-12-06T12:05:00.000Z' }),
      ];
      await reader.readDue();

      // O das 12:05:00 (limite inclusivo) é o deploy do aviso e é descartado; o das 12:05:01 fica.
      expect(
        (await observations()).map((row) => [row.source, row.deployedAt.toISOString()]),
      ).toEqual([
        ['pipeline', '2026-12-06T12:00:00.000Z'],
        ['code', '2026-12-06T12:05:01.000Z'],
      ]);
    });

    it('fronteira da janela, aviso depois da leitura: a leitura a 5 min exatos sai; a 1 s a mais fica', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      // O aviso (12:00) chega depois das duas leituras.
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, { deployedAt: '2026-12-06T11:55:00.000Z' }),
        deploy(1, { deployedAt: '2026-12-06T11:54:59.000Z' }),
      ];
      await reader.readDue();
      expect(await observations()).toHaveLength(2);

      expect((await notify(await ingestToken())).status).toBe(202);

      // A das 11:55:00 (limite inclusivo) é gêmea do aviso e sai; a das 11:54:59 é outro deploy.
      expect(
        (await observations()).map((row) => [row.source, row.deployedAt.toISOString()]),
      ).toEqual([
        ['code', '2026-12-06T11:54:59.000Z'],
        ['pipeline', '2026-12-06T12:00:00.000Z'],
      ]);
    });

    it('aviso e leitura do mesmo deploy ao mesmo tempo: uma observação só', async () => {
      await connect();
      await addEnvironment('lyra');
      await addService('api', 'acme/atlas-server');
      const token = await ingestToken();
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(1, { deployedAt: '2026-12-06T11:59:30.000Z' }),
      ];

      await Promise.all([notify(token), reader.readDue()]);

      expect((await observations()).map((row) => row.source)).toEqual(['pipeline']);
      expect(await prisma.event.count()).toBe(1);
    });
  });

  describe('aplicar a leitura ao ambiente', () => {
    const rowOf = (environmentId: string, serviceId: string) =>
      prisma.environmentService.findUnique({
        where: { environmentId_serviceId: { environmentId, serviceId } },
      });

    it('preenche o serviço vazio com o deploy mais novo, origem da plataforma e evento sem autor', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      // Em uso: o ambiente livre não recebe ticket pela branch (história 26).
      await prisma.environment.update({ where: { id: lyra.id }, data: { usage: 'in_use' } });
      const api = await addService('api', 'acme/atlas-server');
      fakeDeployments.byRepository['acme/atlas-server'] = [
        deploy(2, {
          branch: 'feat/ACME-13',
          deployedAt: '2026-12-06T11:40:00.000Z',
          commit: 'b'.repeat(40),
        }),
        deploy(1),
      ];

      await reader.readDue();

      expect(await rowOf(lyra.id, api.id)).toMatchObject({
        branch: 'feat/ACME-13',
        deployedAt: new Date('2026-12-06T11:40:00.000Z'),
        branchOrigin: 'code',
        detectedCommit: 'b'.repeat(40),
      });
      const events = await prisma.event.findMany({ orderBy: { id: 'asc' } });
      // Os dois deploys, na ordem: o mais antigo preenche, o mais novo troca a branch.
      expect(events).toHaveLength(2);
      expect(events.every((event) => event.origin === 'code' && event.actorId === null)).toBe(true);
      // O ambiente estava sem ticket: recebe o da branch que ficou, com a origem da leitura, no
      // evento do deploy mais novo (história 19).
      expect(
        await prisma.environment.findUniqueOrThrow({
          where: { id: lyra.id },
          select: { ticketKey: true, ticketOrigin: true },
        }),
      ).toEqual({ ticketKey: 'ACME-13', ticketOrigin: 'code' });
      const newest = events.find((event) =>
        JSON.stringify(event.data).includes('"to":"feat/ACME-13"'),
      );
      const oldest = events.find((event) => event !== newest);
      expect(JSON.stringify(newest!.data)).toContain('"field":"ticketKey"');
      expect(JSON.stringify(oldest!.data)).not.toContain('ticketKey');
      // Ler de novo os mesmos deploys não muda nada.
      advance(10 * MINUTE);
      await reader.readDue();
      expect(await prisma.event.count()).toBe(2);
    });

    it('serviço de ambiente que a leitura não reconhece fica como estava', async () => {
      await connect();
      const lyra = await addEnvironment('lyra');
      const api = await addService('api', 'acme/atlas-server');
      fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1, { environment: 'hydra' })];
      await reader.readDue();
      expect(await rowOf(lyra.id, api.id)).toBeNull();
      expect(await prisma.event.count()).toBe(0);
    });
  });

  describe('"Atualizar agora"', () => {
    const refresh = (person: { supabaseId: string }, project = slug()) =>
      send(person, 'post', `/projects/${project}/deploy-reading/refresh`);

    it('o admin lê já, e a resposta é o estado da leitura', async () => {
      await connect();
      await addService('api', 'acme/atlas-server');
      fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];

      const res = await refresh(teams.a.admin);

      expect(res.status).toBe(200);
      expect(deployReadingSchema.parse(res.body).services).toEqual([
        expect.objectContaining({
          name: 'api',
          status: 'ok',
          reason: null,
          readAt: START.toISOString(),
        }),
      ]);
      expect(await observations()).toHaveLength(1);
    });

    it('lê todos os serviços do projeto, mesmo muitos, em levas', async () => {
      await connect();
      for (let i = 0; i < 8; i += 1) await addService(`svc-${i}`, `acme/repo-${i}`, i);
      const res = await refresh(teams.a.admin);
      expect(res.status).toBe(200);
      const { services } = deployReadingSchema.parse(res.body);
      expect(services.every((service) => service.status === 'ok')).toBe(true);
      expect(fakeDeployments.calls).toHaveLength(8);
    });

    it('não consulta de novo um serviço lido há menos de 30 segundos', async () => {
      await connect();
      await addService('api', 'acme/atlas-server');
      await refresh(teams.a.admin);
      advance(10_000);
      await refresh(teams.a.admin);
      expect(fakeDeployments.calls).toHaveLength(1);
      advance(25_000);
      await refresh(teams.a.admin);
      expect(fakeDeployments.calls).toHaveLength(2);
    });

    it('membro não pode (403), e projeto de outra equipe não existe (404)', async () => {
      await connect();
      await addService('api', 'acme/atlas-server');
      expect((await refresh(teams.a.member)).status).toBe(403);
      const other = await refresh(teams.b.admin, slug());
      expect(other.status).toBe(404);
      expect(apiErrorSchema.parse(other.body).code).toBe('NOT_FOUND');
      expect(fakeDeployments.calls).toHaveLength(0);
    });
  });

  it('a tela recebe a leitura e a fonte de cada observação; serviço novo aparece como pendente', async () => {
    await connect();
    await addService('api', 'acme/atlas-server', 0);
    await addService('ui', 'acme/atlas-ui', 1);
    fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];
    await prisma.service.updateMany({
      where: { name: 'ui' },
      data: { deploysClaimUntil: new Date(Date.now() + MINUTE) },
    });
    await reader.readDue();

    const res = await send(teams.a.member, 'get', `/projects/${slug()}/pipeline-notice`);
    const view = pipelineNoticeViewSchema.parse(res.body);
    const list = await send(teams.a.member, 'get', `/projects/${slug()}/deploy-observations`);
    const { items } = observationPageSchema.parse(list.body);
    expect(items.map((item) => item.source)).toEqual(['code']);
    expect(view.reading.available).toBe(true);
    expect(view.reading.services.map((service) => [service.name, service.status])).toEqual([
      ['api', 'ok'],
      ['ui', 'pending'],
    ]);
  });

  it('trocar o repositório no meio de uma leitura não desfaz o recomeço', async () => {
    await connect();
    const api = await addService('api', 'acme/atlas-server');
    fakeDeployments.byRepository['acme/atlas-server'] = [deploy(1)];
    fakeDeployments.duringRead = async () => {
      const edited = await send(teams.a.admin, 'patch', `/projects/${slug()}/services/${api.id}`, {
        version: 0,
        name: 'api',
        baseBranch: 'main',
        repositoryExternalId: 'acme/atlas-novo',
        repositoryUrl: null,
      });
      expect(edited.status).toBe(200);
    };

    await reader.readDue();

    // A leitura do repositório antigo não grava o estado do novo; a reserva é liberada.
    expect(await stateOf(api.id)).toMatchObject({
      repositoryExternalId: 'acme/atlas-novo',
      deploysTriedAt: null,
      deploysSyncedAt: null,
      deploysClaimUntil: null,
    });
  });

  it('trocar o repositório do serviço recomeça a leitura dele', async () => {
    await connect();
    const api = await addService('api', 'acme/atlas-server');
    await reader.readDue();
    expect((await stateOf(api.id)).deploysSyncedAt).not.toBeNull();

    const edited = await send(teams.a.admin, 'patch', `/projects/${slug()}/services/${api.id}`, {
      version: 0,
      name: 'api',
      baseBranch: 'main',
      repositoryExternalId: 'acme/atlas-novo',
      repositoryUrl: null,
    });
    expect(edited.status).toBe(200);
    expect(await stateOf(api.id)).toMatchObject({
      deploysTriedAt: null,
      deploysSyncedAt: null,
      deploysError: null,
    });

    // Editar sem mudar o repositório não apaga o ponto de leitura.
    advance(MINUTE);
    await reader.readDue();
    const kept = (await stateOf(api.id)).deploysSyncedAt;
    await send(teams.a.admin, 'patch', `/projects/${slug()}/services/${api.id}`, {
      version: 0,
      name: 'api renomeada',
      baseBranch: 'main',
      repositoryExternalId: 'acme/atlas-novo',
      repositoryUrl: null,
    });
    expect((await stateOf(api.id)).deploysSyncedAt).toEqual(kept);
  });

  // As duas equipes configuradas igual: mesmo repositório, mesmo ambiente e serviço, mesmo id de
  // deploy e mesmo commit. A plataforma responde por token, então só quem abre a conexão certa
  // recebe a resposta certa; e nada, nem a chave de deduplicação, pode juntar as duas.
  describe('duas equipes configuradas iguais', () => {
    async function configure(team: Teams['a'], token: string) {
      await connect(token, team);
      const environment = await prisma.environment.create({
        data: { projectId: team.project.id, name: 'lyra', slug: 'lyra', type: 'internal' },
      });
      const service = await prisma.service.create({
        data: {
          projectId: team.project.id,
          name: 'api',
          repositoryExternalId: 'acme/atlas-server',
          baseBranch: 'main',
          order: 0,
        },
      });
      return { environment, service };
    }

    it('uma rodada lê as duas: cada observação fica na própria equipe, ligada ao próprio ambiente', async () => {
      const acme = await configure(teams.a, 'valido-acme');
      const vega = await configure(teams.b, 'valido-vega');
      fakeDeployments.byToken = {
        'valido-acme': { 'acme/atlas-server': [deploy(1, { branch: 'feat/ACME-12-login' })] },
        'valido-vega': { 'acme/atlas-server': [deploy(1, { branch: 'feat/VEGA-7-busca' })] },
      };

      expect(await reader.readDue()).toBe(2);

      const rows = await prisma.deployObservation.findMany({ orderBy: { branch: 'asc' } });
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        teamId: teams.a.team.id,
        projectId: teams.a.project.id,
        environmentId: acme.environment.id,
        serviceId: acme.service.id,
        branch: 'feat/ACME-12-login',
        commit: SHA,
      });
      expect(rows[1]).toMatchObject({
        teamId: teams.b.team.id,
        projectId: teams.b.project.id,
        environmentId: vega.environment.id,
        serviceId: vega.service.id,
        branch: 'feat/VEGA-7-busca',
        commit: SHA,
      });
      // A branch de cada deploy foi aplicada só ao ambiente da própria equipe.
      const branchOf = async (environmentId: string) =>
        (await prisma.environmentService.findMany({ where: { environmentId } })).map(
          (row) => row.branch,
        );
      await expect(branchOf(acme.environment.id)).resolves.toEqual(['feat/ACME-12-login']);
      await expect(branchOf(vega.environment.id)).resolves.toEqual(['feat/VEGA-7-busca']);
      // Uma consulta de cada equipe, cada uma com o seu token.
      expect(fakeDeployments.calls.map((call) => call.token).sort()).toEqual([
        'valido-acme',
        'valido-vega',
      ]);
    });

    it('ler de novo não repete nem mistura: cada equipe continua com a sua observação', async () => {
      await configure(teams.a, 'valido-acme');
      await configure(teams.b, 'valido-vega');
      fakeDeployments.byToken = {
        'valido-acme': { 'acme/atlas-server': [deploy(1)] },
        'valido-vega': { 'acme/atlas-server': [deploy(1)] },
      };

      await reader.readDue();
      advance(6 * MINUTE);
      expect(await reader.readDue()).toBe(2);

      const counts = await prisma.deployObservation.groupBy({ by: ['teamId'], _count: true });
      expect(counts.map((row) => [row.teamId, row._count]).sort()).toEqual(
        [
          [teams.a.team.id, 1],
          [teams.b.team.id, 1],
        ].sort(),
      );
    });
  });

  // O banco aceita ligar ao projeto a conexão de outra equipe (a chave estrangeira só olha o id):
  // a defesa é abrir a conexão com a equipe do projeto.
  it('conexão de código de outra equipe ligada ao projeto por engano: a plataforma nem é chamada', async () => {
    await addService('api', 'acme/atlas-server');
    await addEnvironment('lyra');
    const theirs = await send(teams.b.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código da Vega',
      baseUrl: null,
      token: 'valido-vega',
    });
    expect(theirs.status).toBe(201);
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { codeConnectionId: theirs.body.id },
    });
    fakeDeployments.byToken = { 'valido-vega': { 'acme/atlas-server': [deploy(1)] } };

    await reader.readDue();

    expect(fakeDeployments.calls).toEqual([]);
    expect(await observations()).toHaveLength(0);
  });
});
