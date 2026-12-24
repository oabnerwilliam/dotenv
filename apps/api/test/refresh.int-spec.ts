// A conferência pedida pelo admin (fase 2, história 28): "Atualizar o board" lê os deploys, roda a
// regra do merge e lê os tickets, nessa ordem; o "Atualizar agora" da aba Código, as duas primeiras.
import { boardRefreshSchema, codeRefreshSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import type { PullRequestInfo } from '../src/adapters/types';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RefreshService } from '../src/refresh/refresh.service';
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
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const START = new Date('2026-12-10T12:00:00.000Z');
const SINCE = new Date('2026-12-09T09:00:00.000Z');
const PR_KEY = 'acme/atlas-api#feat/ACME-1';

const merged: PullRequestInfo = {
  state: 'merged',
  baseBranch: 'main',
  mergedAt: '2026-12-10T10:00:00.000Z',
  url: 'https://git.acme.example/acme/atlas/pull/1',
};

describe('conferência pedida pelo admin', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let refresh: RefreshService;
  let teams: Teams;
  const clock: Clock = { now: () => START };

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
    refresh = app.get(RefreshService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    refresh.deadlineMs = 90_000;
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
  const boardRoute = () => `/projects/${slug()}/refresh`;
  const codeRoute = () => `/projects/${slug()}/deploy-reading/refresh`;

  async function connection(kind: 'code' | 'tracker') {
    const created = await send(teams.a.admin, 'post', '/connections', {
      kind,
      provider: kind === 'code' ? 'falsa_codigo' : 'falsa_tarefas',
      name: kind === 'code' ? 'Código da equipe' : 'Tarefas da equipe',
      baseUrl: kind === 'code' ? null : 'https://tarefas.acme.example',
      token: 'valido',
    });
    expect(created.status).toBe(201);
    return created.body.id as string;
  }

  // As duas conexões, as duas regras de liberação ligadas e um ambiente em uso na feature.
  async function setup(env: object = {}) {
    const codeConnectionId = await connection('code');
    const trackerConnectionId = await connection('tracker');
    const chosen = await send(teams.a.admin, 'put', `/projects/${slug()}/connections`, {
      codeConnectionId,
      trackerConnectionId,
    });
    expect(chosen.status).toBe(200);
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: {
        releaseOnMerge: true,
        releaseOnStatus: true,
        releaseStatuses: ['Concluído'],
        trackerProjectKey: 'TAREFA',
      },
    });
    fakeStatuses.byProject.TAREFA = ['Em teste', 'Concluído'];
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Frete', 'Em teste') };
    const api = await prisma.service.create({
      data: {
        projectId: teams.a.project.id,
        name: 'api',
        repositoryExternalId: 'acme/atlas-api',
        baseBranch: 'main',
        order: 1,
      },
    });
    const lyra = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'lyra',
        slug: 'lyra',
        type: 'internal',
        usage: 'in_use',
        usageSince: SINCE,
        ticketKey: 'TAREFA-1',
        ticketStatus: 'Em teste',
        ticketOrigin: 'tracker',
        ...env,
      },
    });
    await prisma.environmentService.create({
      data: { environmentId: lyra.id, serviceId: api.id, branch: 'feat/ACME-1' },
    });
    return lyra;
  }
  const reload = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });

  async function board() {
    const response = await send(teams.a.admin, 'post', boardRoute());
    expect(response.status).toBe(200);
    return boardRefreshSchema.strict().parse(response.body);
  }

  it('libera pelo PR mesclado e responde com o nome do ambiente', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;

    expect(await board()).toEqual({ released: ['lyra'], failed: [] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'free' });
  });

  it('libera pelo status do ticket e responde com o nome do ambiente', async () => {
    const lyra = await setup();
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Frete', 'Concluído') };

    expect(await board()).toEqual({ released: ['lyra'], failed: [] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'free' });
  });

  it('confere os deploys antes do merge, e o merge antes dos tickets', async () => {
    await setup();
    const order: string[] = [];
    fakePullRequests.beforeAnswer = async () => void order.push('merge');
    fakeDeployments.duringRead = async () => void order.push('deploys');
    fakeTickets.duringRead = async () => void order.push('tickets');

    await board();

    expect(order).toEqual(['deploys', 'merge', 'tickets']);
  });

  it('um deploy novo ainda não lido não é liberado pelo PR da branch anterior', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;
    // A branch veio de um deploy: a digitada à mão não é substituída pelo deploy novo.
    await prisma.environmentService.updateMany({
      where: { environmentId: lyra.id },
      data: { branchOrigin: 'code' },
    });
    fakeDeployments.byRepository = {
      'acme/atlas-api': [
        {
          externalId: '1',
          environment: 'lyra',
          branch: 'feat/ACME-2',
          commit: 'a'.repeat(40),
          deployedAt: '2026-12-10T11:00:00.000Z',
        },
      ],
    };

    expect(await board()).toEqual({ released: [], failed: [] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'in_use' });
  });

  const failDeploys = () => {
    fakeDeployments.duringRead = async () => {
      throw new Error('plataforma fora do ar');
    };
  };

  it('sem os deploys lidos, não libera pelo PR e aponta os dois', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;
    failDeploys();

    expect(await board()).toEqual({ released: [], failed: ['deploys', 'merge'] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'in_use' });
    expect(fakePullRequests.calls).toEqual([]);
  });

  it('com a regra do merge desligada, a falha dos deploys não cita os PRs', async () => {
    await setup();
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { releaseOnMerge: false },
    });
    failDeploys();

    expect(await board()).toEqual({ released: [], failed: ['deploys'] });
  });

  it('deploys sendo lidos por outra instância contam como não conferidos', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;
    await prisma.service.updateMany({
      where: { projectId: teams.a.project.id },
      data: { deploysClaimUntil: new Date('2999-01-01T00:00:00.000Z') },
    });

    expect(await board()).toEqual({ released: [], failed: ['deploys', 'merge'] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'in_use' });
  });

  it('a falha nos deploys não impede os tickets', async () => {
    const lyra = await setup();
    failDeploys();
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Frete', 'Concluído') };

    expect(await board()).toEqual({ released: ['lyra'], failed: ['deploys', 'merge'] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'free' });
  });

  it('a plataforma fora do ar aparece em cada leitura que falhou', async () => {
    await setup();
    fakePullRequests.down = true;
    fakeTickets.down = true;

    expect(await board()).toEqual({ released: [], failed: ['merge', 'tickets'] });
  });

  it('a lista de status que não vem deixa os tickets como não conferidos', async () => {
    await setup();
    fakeStatuses.down = true;

    expect(await board()).toEqual({ released: [], failed: ['tickets'] });
  });

  it('um segundo pedido logo depois repete o que não foi conferido', async () => {
    await setup();
    fakePullRequests.down = true;
    fakeStatuses.down = true;
    expect(await board()).toEqual({ released: [], failed: ['merge', 'tickets'] });

    expect(await board()).toEqual({ released: [], failed: ['merge', 'tickets'] });
  });

  it('tickets sendo lidos por outra instância contam como não conferidos', async () => {
    await setup();
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { ticketsClaimUntil: new Date('2999-01-01T00:00:00.000Z') },
    });
    fakePullRequests.byBranch[PR_KEY] = { ...merged, state: 'open', mergedAt: null };

    expect(await board()).toEqual({ released: [], failed: ['tickets'] });
  });

  it('projeto sem conexões: nada liberado e nada a apontar', async () => {
    expect(await board()).toEqual({ released: [], failed: [] });
  });

  it('passado o prazo, responde com o que falta em failed e termina depois', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;
    let open = () => {};
    const gate = new Promise<void>((resolve) => (open = resolve));
    fakeDeployments.duringRead = () => gate;
    refresh.deadlineMs = 200;

    expect(await board()).toEqual({ released: [], failed: ['deploys', 'merge', 'tickets'] });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'in_use' });

    open();
    await waitUntil(async () => (await reload(lyra.id)).usage === 'free');
  });

  it('a aba Código confere o merge e os deploys, e não os tickets', async () => {
    const lyra = await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;

    const response = await send(teams.a.admin, 'post', codeRoute());

    expect(response.status).toBe(200);
    expect(codeRefreshSchema.strict().parse(response.body)).toMatchObject({
      available: true,
      released: ['lyra'],
      failed: [],
      services: [{ name: 'api', status: 'ok' }],
    });
    expect(await reload(lyra.id)).toMatchObject({ usage: 'free' });
    expect(fakeTickets.reads).toEqual([]);
  });

  it.each([
    ['board', boardRoute],
    ['aba Código', codeRoute],
  ])('%s: membro recebe 403 e outra equipe, 404, sem consultar nada', async (_name, route) => {
    await setup();
    fakePullRequests.byBranch[PR_KEY] = merged;

    expect((await send(teams.a.member, 'post', route())).status).toBe(403);
    expect((await send(teams.b.admin, 'post', route())).status).toBe(404);
    expect(fakePullRequests.calls).toEqual([]);
    expect(fakeDeployments.calls).toEqual([]);
    expect(fakeTickets.reads).toEqual([]);
  });
});

// O que acontece depois da resposta não tem promessa para esperar: olha até valer.
async function waitUntil(done: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('não aconteceu a tempo');
}
