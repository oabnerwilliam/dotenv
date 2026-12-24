// A branch lembrada (fase 2, história 28; ADR 0017): cada serviço de um ambiente guarda a última
// branch fora da base que um deploy colocou ali. A liberação pelo PR pergunta por ela depois de o
// pipeline reimplantar a base. Some quando o ambiente fica livre.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import type { DeploymentInfo } from '../src/adapters/types';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { DeployReaderService } from '../src/deploy-reader/deploy-reader.service';
import { MergeReleaseService } from '../src/merge-release/merge-release.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TicketSyncService } from '../src/tickets/ticket-sync.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import {
  fakeDeployments,
  fakeProviders,
  fakePullRequests,
  fakeStatuses,
  fakeTicket,
  fakeTickets,
} from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const MINUTE = 60_000;
const START = new Date('2026-12-10T12:00:00.000Z');
const SINCE = new Date('2026-12-09T09:00:00.000Z');

const deploy = (id: number, branch: string, deployedAt: string): DeploymentInfo => ({
  externalId: String(id),
  environment: 'lyra',
  branch,
  commit: String(id).repeat(40).slice(0, 40),
  deployedAt,
});

describe('branch de feature lembrada', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let reader: DeployReaderService;
  let release: MergeReleaseService;
  let tickets: TicketSyncService;
  let teams: Teams;
  let now = START;
  const clock: Clock = { now: () => now };
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeAll(async () => {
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
    release = app.get(MergeReleaseService);
    tickets = app.get(TicketSyncService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    now = START;
    fakeDeployments.byRepository = {};
    fakeDeployments.byToken = {};
    fakeDeployments.calls = [];
    fakeDeployments.duringRead = null;
    fakePullRequests.reset();
    fakeTickets.reset();
    fakeStatuses.reset();
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const slug = () => teams.a.project.slug;
  const path = (action: string) => `/projects/${slug()}/environments/lyra/${action}`;

  async function connectCode() {
    const created = await send(teams.a.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código da equipe',
      baseUrl: null,
      token: 'valido',
    });
    expect(created.status).toBe(201);
    const chosen = await send(teams.a.admin, 'put', `/projects/${slug()}/connections`, {
      codeConnectionId: created.body.id,
      trackerConnectionId: null,
    });
    expect(chosen.status).toBe(200);
  }

  const addService = (name: string, repository: string, order = 0) =>
    prisma.service.create({
      data: {
        projectId: teams.a.project.id,
        name,
        repositoryExternalId: repository,
        baseBranch: 'main',
        order,
      },
    });
  const addEnvironment = (extra: object = {}) =>
    prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'lyra',
        slug: 'lyra',
        type: 'internal',
        usageSince: SINCE,
        ...extra,
      },
    });
  const rowOf = (environmentId: string, serviceId: string) =>
    prisma.environmentService.findUniqueOrThrow({
      where: { environmentId_serviceId: { environmentId, serviceId } },
    });
  const reload = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });

  // Uma leitura de deploys de um repositório, passado o espaçamento da anterior.
  async function read(repository: string, ...deployments: DeploymentInfo[]) {
    fakeDeployments.byRepository = { [repository]: deployments };
    advance(6 * MINUTE);
    await reader.refresh(teams.a.team.id, slug());
  }

  describe('o que o deploy grava', () => {
    async function setup(extra: object = {}) {
      await connectCode();
      const env = await addEnvironment(extra);
      const api = await addService('api', 'acme/atlas-api', 0);
      const web = await addService('web', 'acme/atlas-web', 1);
      return { env, api, web };
    }

    it('deploy de feature grava a lembrada; o deploy da base por cima a mantém', async () => {
      const { env, api } = await setup();

      await read('acme/atlas-api', deploy(1, 'feat/ACME-1', '2026-12-10T10:00:00.000Z'));
      expect(await rowOf(env.id, api.id)).toMatchObject({
        branch: 'feat/ACME-1',
        featureBranch: 'feat/ACME-1',
      });

      await read('acme/atlas-api', deploy(2, 'main', '2026-12-10T11:00:00.000Z'));
      expect(await rowOf(env.id, api.id)).toMatchObject({
        branch: 'main',
        featureBranch: 'feat/ACME-1',
      });
      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
    });

    it('feature e base do mesmo serviço na mesma rodada, com o ambiente em uso: a lembrada fica', async () => {
      const { env, api } = await setup({ usage: 'in_use' });

      await read(
        'acme/atlas-api',
        deploy(1, 'feat/ACME-1', '2026-12-10T10:00:00.000Z'),
        deploy(2, 'main', '2026-12-10T11:00:00.000Z'),
      );

      expect(await rowOf(env.id, api.id)).toMatchObject({
        branch: 'main',
        featureBranch: 'feat/ACME-1',
      });
    });

    it('branch digitada à mão não impede gravar a lembrada', async () => {
      const { env, api } = await setup({ usage: 'in_use' });
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: api.id, branch: 'feat/a-mao' },
      });

      await read('acme/atlas-api', deploy(1, 'feat/ACME-1', '2026-12-10T10:00:00.000Z'));

      expect(await rowOf(env.id, api.id)).toMatchObject({
        branch: 'feat/a-mao',
        branchOrigin: 'manual',
        featureBranch: 'feat/ACME-1',
      });
    });

    it('deploy da base num ambiente livre apaga a lembrada', async () => {
      const { env, api } = await setup();
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: api.id, featureBranch: 'feat/velha' },
      });

      await read('acme/atlas-api', deploy(1, 'main', '2026-12-10T11:00:00.000Z'));

      expect(await rowOf(env.id, api.id)).toMatchObject({ branch: 'main', featureBranch: null });
    });

    it('deploy da base num ambiente reservado mantém a lembrada', async () => {
      const { env, api } = await setup();
      await prisma.reservation.create({
        data: { environmentId: env.id, userId: teams.a.member.id, expiresAt: null },
      });

      await read('acme/atlas-api', deploy(1, 'feat/ACME-1', '2026-12-10T10:00:00.000Z'));
      await read('acme/atlas-api', deploy(2, 'main', '2026-12-10T11:00:00.000Z'));

      expect(await rowOf(env.id, api.id)).toMatchObject({
        branch: 'main',
        featureBranch: 'feat/ACME-1',
      });
    });
  });

  describe('o que apaga a lembrada: todo caminho que deixa o ambiente livre', () => {
    async function remembered(extra: object = {}) {
      const api = await addService('api', 'acme/atlas-api');
      const env = await addEnvironment({ usage: 'in_use', ...extra });
      await prisma.environmentService.create({
        data: {
          environmentId: env.id,
          serviceId: api.id,
          branch: 'feat/ACME-1',
          featureBranch: 'feat/ACME-1',
        },
      });
      return { env, api };
    }
    const expectForgotten = async (envId: string, serviceId: string) => {
      expect(await reload(envId)).toMatchObject({ usage: 'free' });
      // A branch visível fica, como em "Liberar".
      expect(await rowOf(envId, serviceId)).toMatchObject({
        branch: 'feat/ACME-1',
        featureBranch: null,
      });
    };

    it('"Liberar"', async () => {
      const { env, api } = await remembered();

      const response = await send(teams.a.admin, 'post', path('release'), {
        version: 0,
        expectedReservationId: null,
        note: null,
      });

      expect(response.status).toBe(200);
      await expectForgotten(env.id, api.id);
    });

    it('uso editado para livre', async () => {
      const { env, api } = await remembered();

      const response = await send(teams.a.member, 'patch', path('details'), {
        version: 0,
        usage: 'free',
        ticket: { key: null, title: null, status: null },
        devName: null,
        qaName: null,
        services: [{ serviceId: api.id, branch: 'feat/ACME-1', deployedAt: null }],
      });

      expect(response.status).toBe(200);
      await expectForgotten(env.id, api.id);
    });

    it('reserva vencida sem deploy durante ela', async () => {
      const { env, api } = await remembered();
      await prisma.reservation.create({
        data: {
          environmentId: env.id,
          userId: teams.a.member.id,
          expiresAt: new Date(START.getTime() - MINUTE),
        },
      });

      expect((await send(teams.a.member, 'get', `/projects/${slug()}/board`)).status).toBe(200);

      await expectForgotten(env.id, api.id);
    });

    it('status do ticket', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: {
          releaseOnStatus: true,
          releaseStatuses: ['Concluído'],
          trackerProjectKey: 'TAREFA',
        },
      });
      fakeStatuses.byProject.TAREFA = ['Em teste', 'Concluído'];
      fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Frete', 'Concluído') };
      const { env, api } = await remembered({
        ticketKey: 'TAREFA-1',
        ticketStatus: 'Em teste',
        ticketOrigin: 'tracker',
      });

      // Nunca lido: a rodada o pega, qualquer que seja o intervalo.
      await tickets.readDue();

      await expectForgotten(env.id, api.id);
    });

    // Um bloqueio por cima de um livre: os deploys que chegam nele gravam a lembrada, e o
    // desbloqueio é o caminho que devolve o ambiente a livre.
    async function blockAndUnblock() {
      const blocked = await send(teams.a.admin, 'post', path('block'), {
        reason: 'infra',
        description: 'Troca de rede',
        forecast: null,
      });
      expect(blocked.status).toBeLessThan(300);
      const response = await send(teams.a.admin, 'post', path('unblock'), {
        expectedBlockId: blocked.body.block.id,
      });
      expect(response.status).toBeLessThan(300);
    }

    it('desbloquear um ambiente que estava livre', async () => {
      const { env, api } = await remembered({ usage: 'free' });

      await blockAndUnblock();

      await expectForgotten(env.id, api.id);
    });

    it('desbloquear um ambiente em uso mantém a lembrada', async () => {
      const { env, api } = await remembered();

      await blockAndUnblock();

      expect((await rowOf(env.id, api.id)).featureBranch).toBe('feat/ACME-1');
    });

    it('PR mesclado', async () => {
      await connectCode();
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { releaseOnMerge: true },
      });
      fakePullRequests.byBranch['acme/atlas-api#feat/ACME-1'] = {
        state: 'merged',
        baseBranch: 'main',
        mergedAt: '2026-12-10T10:00:00.000Z',
        url: 'https://git.acme.example/acme/atlas/pull/1',
      };
      const { env, api } = await remembered();

      await release.readDue();

      await expectForgotten(env.id, api.id);
    });
  });

  it('a migração lembra quem já está numa feature vinda de deploy, em uso ou reservado', async () => {
    const api = await addService('api', 'acme/atlas-api', 0);
    const web = await addService('web', 'acme/atlas-web', 1);
    const make = async (name: string, extra: object, branch: string, origin: 'code' | 'manual') => {
      const env = await addEnvironment({ name, slug: name, ...extra });
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: api.id, branch, branchOrigin: origin },
      });
      return env;
    };
    const used = await make('em-uso', { usage: 'in_use' }, 'feat/ACME-1', 'code');
    const reserved = await make('reservado', {}, 'feat/ACME-2', 'code');
    await prisma.reservation.create({
      data: { environmentId: reserved.id, userId: teams.a.member.id, expiresAt: null },
    });
    const free = await make('livre', {}, 'feat/ACME-3', 'code');
    const typed = await make('a-mao', { usage: 'in_use' }, 'feat/ACME-4', 'manual');
    await prisma.environmentService.create({
      data: { environmentId: used.id, serviceId: web.id, branch: 'main', branchOrigin: 'code' },
    });

    const sql = readFileSync(
      join(__dirname, '../prisma/migrations/20261224120000_branch_lembrada/migration.sql'),
      'utf8',
    );
    const backfill = sql.slice(sql.indexOf('UPDATE "environment_services"'));
    await prisma.$executeRawUnsafe(backfill);

    expect((await rowOf(used.id, api.id)).featureBranch).toBe('feat/ACME-1');
    expect((await rowOf(used.id, web.id)).featureBranch).toBeNull();
    expect((await rowOf(reserved.id, api.id)).featureBranch).toBe('feat/ACME-2');
    expect((await rowOf(free.id, api.id)).featureBranch).toBeNull();
    expect((await rowOf(typed.id, api.id)).featureBranch).toBeNull();
  });
});
