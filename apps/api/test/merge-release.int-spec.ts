// Liberação automática pelo PR mesclado (fase 2, história 12): a consulta periódica olha o PR da
// branch de cada serviço dos ambientes "em uso" e libera quando todos foram mesclados na base.
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import type { PullRequestInfo } from '../src/adapters/types';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { MergeReleaseService } from '../src/merge-release/merge-release.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeProviders, fakePullRequests } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const MINUTE = 60_000;
const START = new Date('2026-12-10T12:00:00.000Z');
const IN_USE_SINCE = new Date('2026-12-09T09:00:00.000Z');
const MERGED_AT = '2026-12-10T10:00:00.000Z';

const merged = (base = 'main', mergedAt = MERGED_AT): PullRequestInfo => ({
  state: 'merged',
  baseBranch: base,
  mergedAt,
  url: 'https://git.acme.example/acme/atlas/pull/1',
});
const open = (): PullRequestInfo => ({
  state: 'open',
  baseBranch: 'main',
  mergedAt: null,
  url: 'https://git.acme.example/acme/atlas/pull/2',
});

describe('liberação pelo PR mesclado', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let release: MergeReleaseService;
  let teams: Teams;
  let now = START;
  const clock: Clock = { now: () => now };
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeAll(async () => {
    // Cinco minutos: dá sentido a "ainda não é hora". O temporizador é desligado ao fechar a app.
    process.env.RELEASE_CHECK_INTERVAL_SECONDS = '300';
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
    release = app.get(MergeReleaseService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    now = START;
    fakePullRequests.reset();
  });

  afterAll(async () => {
    process.env.RELEASE_CHECK_INTERVAL_SECONDS = '0';
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));

  // A conexão de código nasce pela API (o token fica cifrado) e é escolhida pelo projeto.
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

  const service = (name: string, repository: string | null, order: number) =>
    prisma.service.create({
      data: {
        projectId: teams.a.project.id,
        name,
        repositoryExternalId: repository,
        baseBranch: 'main',
        order,
      },
    });

  // Projeto com a regra ligada, dois serviços e um ambiente em uso com as duas branches.
  async function setup(extra: object = {}) {
    await connect();
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { releaseOnMerge: true },
    });
    const api = await service('api', 'acme/atlas-api', 1);
    const web = await service('web', 'acme/atlas-web', 2);
    const env = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'lyra',
        slug: 'lyra',
        type: 'internal',
        usage: 'in_use',
        usageSince: IN_USE_SINCE,
        ticketKey: 'ACME-1',
        ticketOrigin: 'tracker',
        devName: 'Alex Souza',
        ...extra,
      },
    });
    for (const [row, branch] of [
      [api, 'feat/ACME-1'],
      [web, 'feat/ACME-1'],
    ] as const) {
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: row.id, branch },
      });
    }
    return { env, api, web };
  }
  const reload = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });
  const released = () => prisma.event.findMany({ where: { type: 'released' } });
  const prs = (api: PullRequestInfo | null, web: PullRequestInfo | null) => {
    if (api) fakePullRequests.byBranch['acme/atlas-api#feat/ACME-1'] = api;
    if (web) fakePullRequests.byBranch['acme/atlas-web#feat/ACME-1'] = web;
  };

  it('libera quando os PRs de todos os serviços foram mesclados na base, e grava o evento', async () => {
    const { env } = await setup();
    prs(merged(), merged());

    expect(await release.readDue()).toBe(1);

    expect(await reload(env.id)).toMatchObject({
      usage: 'free',
      usageSince: START,
      ticketKey: null,
      devName: null,
      version: env.version + 1,
    });
    const events = await released();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      environmentId: env.id,
      actorId: null,
      origin: 'code',
      data: { kind: 'usage' },
    });
    // As branches ficam (como em "Liberar").
    await expect(
      prisma.environmentService.count({ where: { environmentId: env.id, branch: 'feat/ACME-1' } }),
    ).resolves.toBe(2);
  });

  it('vem desligada: com a regra desligada, o projeto nem é consultado', async () => {
    const { env } = await setup();
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { releaseOnMerge: false },
    });
    prs(merged(), merged());

    expect(await release.readDue()).toBe(0);

    expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
    expect(fakePullRequests.calls).toEqual([]);
  });

  it.each([
    ['um PR ainda aberto', () => prs(merged(), open())],
    ['um serviço sem PR', () => prs(merged(), null)],
    ['PR mesclado em outra branch', () => prs(merged(), merged('release'))],
    [
      'PR mesclado antes de o ambiente ficar em uso',
      () => prs(merged(), merged('main', '2026-12-08T10:00:00.000Z')),
    ],
  ])('dúvida não libera: %s', async (_name, arrange) => {
    const { env } = await setup();
    arrange();

    await release.readDue();

    expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketKey: 'ACME-1' });
    expect(await released()).toHaveLength(0);
  });

  it('falha da plataforma não libera e não derruba a rodada', async () => {
    const { env } = await setup();
    prs(merged(), merged());
    fakePullRequests.down = true;

    expect(await release.readDue()).toBe(1);

    expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
  });

  it('serviço sem repositório deixa o ambiente na dúvida', async () => {
    const { env, web } = await setup();
    await prisma.service.update({ where: { id: web.id }, data: { repositoryExternalId: null } });
    prs(merged(), merged());

    await release.readDue();

    expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
  });

  it('serviço na própria base é neutro, mas sozinho não libera', async () => {
    const { env, web } = await setup();
    await prisma.environmentService.update({
      where: { environmentId_serviceId: { environmentId: env.id, serviceId: web.id } },
      data: { branch: 'main' },
    });
    prs(merged(), null);

    await release.readDue();
    expect(await reload(env.id)).toMatchObject({ usage: 'free' });
    // Só o serviço fora da base foi consultado.
    expect(fakePullRequests.calls).toEqual(['acme/atlas-api#feat/ACME-1']);

    // Todos na base: nada a conferir, nada é liberado.
    const other = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'vega',
        slug: 'vega',
        type: 'internal',
        usage: 'in_use',
        usageSince: IN_USE_SINCE,
      },
    });
    await prisma.environmentService.create({
      data: { environmentId: other.id, serviceId: web.id, branch: 'main' },
    });
    advance(6 * MINUTE);
    await release.readDue();
    expect(await reload(other.id)).toMatchObject({ usage: 'in_use' });
  });

  it('só atinge ambiente em uso: livre, reservado e bloqueado ficam como estão', async () => {
    const { env } = await setup();
    prs(merged(), merged());
    await prisma.reservation.create({
      data: { environmentId: env.id, userId: teams.a.member.id, expiresAt: null },
    });

    await release.readDue();
    expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });

    await prisma.reservation.deleteMany();
    await prisma.block.create({
      data: {
        environmentId: env.id,
        userId: teams.a.member.id,
        reason: 'infra',
        description: 'Troca do banco.',
      },
    });
    advance(6 * MINUTE);
    await release.readDue();
    expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });

    await prisma.block.deleteMany();
    await prisma.environment.update({ where: { id: env.id }, data: { usage: 'free' } });
    advance(6 * MINUTE);
    expect(await release.readDue()).toBe(0);
    expect(await released()).toHaveLength(0);
  });

  it('só relê depois do intervalo', async () => {
    await setup();
    prs(merged(), open());

    expect(await release.readDue()).toBe(1);
    advance(MINUTE);
    expect(await release.readDue()).toBe(0);
    advance(5 * MINUTE);
    expect(await release.readDue()).toBe(1);
  });

  it('projeto reservado por outra instância não é lido', async () => {
    await setup();
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { releaseClaimUntil: new Date(START.getTime() + 10 * MINUTE) },
    });

    expect(await release.readDue()).toBe(0);
  });

  it('o ambiente editado durante a consulta fica como está e é reavaliado na próxima rodada', async () => {
    const { env } = await setup();
    prs(merged(), merged());
    fakePullRequests.beforeAnswer = async () => {
      await prisma.environment.update({
        where: { id: env.id },
        data: { devName: 'Bia Lima', version: { increment: 1 } },
      });
    };

    await release.readDue();
    expect(await reload(env.id)).toMatchObject({ usage: 'in_use', devName: 'Bia Lima' });

    fakePullRequests.beforeAnswer = null;
    advance(6 * MINUTE);
    await release.readDue();
    expect(await reload(env.id)).toMatchObject({ usage: 'free' });
  });

  it('cada equipe só lê com a própria conexão: projeto de outra equipe não é tocado', async () => {
    await setup();
    prs(merged(), merged());
    const theirs = await prisma.environment.create({
      data: {
        projectId: teams.b.project.id,
        name: 'lyra',
        slug: 'lyra',
        type: 'internal',
        usage: 'in_use',
        usageSince: IN_USE_SINCE,
      },
    });

    await release.readDue();

    expect(await reload(theirs.id)).toMatchObject({ usage: 'in_use' });
  });

  // As duas equipes configuradas igual: mesmo repositório, mesma branch, mesmo nome de ambiente. A
  // plataforma responde por token, então só quem abre a conexão certa recebe o PR certo. Antes, o
  // projeto da Vega nem era escolhido pela rodada.
  describe('duas equipes configuradas iguais', () => {
    // Um projeto com a regra ligada e um ambiente "em uso" na branch `feat/ACME-1`.
    async function configure(team: Teams['a'], token: string) {
      await connect(token, team);
      await prisma.project.update({
        where: { id: team.project.id },
        data: { releaseOnMerge: true },
      });
      const api = await prisma.service.create({
        data: {
          projectId: team.project.id,
          name: 'api',
          repositoryExternalId: 'acme/atlas-api',
          baseBranch: 'main',
          order: 1,
        },
      });
      const env = await prisma.environment.create({
        data: {
          projectId: team.project.id,
          name: 'lyra',
          slug: 'lyra',
          type: 'internal',
          usage: 'in_use',
          usageSince: IN_USE_SINCE,
          ticketKey: 'ACME-1',
          ticketOrigin: 'tracker',
        },
      });
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: api.id, branch: 'feat/ACME-1' },
      });
      return env;
    }

    it.each([
      ['a Acme mescla e a Vega não', 'valido-acme', 'valido-vega'],
      ['a Vega mescla e a Acme não', 'valido-vega', 'valido-acme'],
    ])('%s: só o ambiente de quem mesclou é liberado', async (_name, mergedBy, openBy) => {
      const acme = await configure(teams.a, 'valido-acme');
      const vega = await configure(teams.b, 'valido-vega');
      const key = 'acme/atlas-api#feat/ACME-1';
      fakePullRequests.byToken = { [mergedBy]: { [key]: merged() }, [openBy]: { [key]: open() } };

      expect(await release.readDue()).toBe(2);

      const [freed, kept] = mergedBy === 'valido-acme' ? [acme, vega] : [vega, acme];
      expect(await reload(freed.id)).toMatchObject({ usage: 'free', ticketKey: null });
      expect(await reload(kept.id)).toMatchObject({ usage: 'in_use', ticketKey: 'ACME-1' });
      const events = await released();
      expect(events.map((event) => event.environmentId)).toEqual([freed.id]);
      // Uma consulta de cada equipe, cada uma com o seu token.
      expect([...fakePullRequests.tokens].sort()).toEqual(['valido-acme', 'valido-vega']);
    });
  });

  // O banco aceita ligar ao projeto a conexão de outra equipe (a chave estrangeira só olha o id):
  // a defesa é abrir a conexão com a equipe do projeto. A conexão da Vega é válida e o PR dela
  // estaria mesclado: se a rodada a abrisse, o ambiente da Acme seria liberado.
  it('conexão de código de outra equipe ligada ao projeto por engano: nada é consultado nem liberado', async () => {
    const { env } = await setup();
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
    fakePullRequests.byToken = {
      'valido-vega': {
        'acme/atlas-api#feat/ACME-1': merged(),
        'acme/atlas-web#feat/ACME-1': merged(),
      },
    };

    await release.readDue();

    expect(fakePullRequests.calls).toEqual([]);
    expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketKey: 'ACME-1' });
    expect(await released()).toHaveLength(0);
  });

  describe('depois de a base ser reimplantada (ADR 0017)', () => {
    // O serviço mostra a base vinda de um deploy, com a feature lembrada.
    const redeployed = (environmentId: string, serviceId: string, origin = 'code' as const) =>
      prisma.environmentService.update({
        where: { environmentId_serviceId: { environmentId, serviceId } },
        data: { branch: 'main', branchOrigin: origin, featureBranch: 'feat/ACME-1' },
      });

    it('todos na base: pergunta pelas branches lembradas e libera', async () => {
      const { env, api, web } = await setup();
      await redeployed(env.id, api.id);
      await redeployed(env.id, web.id);
      prs(merged(), merged());

      await release.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'free' });
    });

    it('um voltou para a base sem merge e o outro foi mesclado: não libera', async () => {
      const { env, api } = await setup();
      await redeployed(env.id, api.id);
      prs(null, merged());

      await release.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
    });

    it('base sem lembrança: não há o que perguntar', async () => {
      const { env } = await setup();
      await prisma.environmentService.updateMany({
        where: { environmentId: env.id },
        data: { branch: 'main', branchOrigin: 'code' },
      });

      await release.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
      expect(fakePullRequests.calls).toEqual([]);
    });

    it('base digitada à mão: ignora a lembrada', async () => {
      const { env, api, web } = await setup();
      await redeployed(env.id, api.id);
      await prisma.environmentService.update({
        where: { environmentId_serviceId: { environmentId: env.id, serviceId: web.id } },
        data: { branch: 'main', branchOrigin: 'manual', featureBranch: 'feat/ACME-9' },
      });
      prs(merged(), null);

      await release.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'free' });
      expect(fakePullRequests.calls).toEqual(['acme/atlas-api#feat/ACME-1']);
    });
  });

  describe('sob demanda (releaseNow)', () => {
    const now_ = () => release.releaseNow(teams.a.team.id, teams.a.project.id);
    const NOTHING = { released: [], failed: false };

    it('libera sem esperar o intervalo e devolve o nome do ambiente', async () => {
      const { env } = await setup();
      prs(merged(), open());
      await release.readDue();
      prs(merged(), merged());
      advance(MINUTE);

      expect(await now_()).toEqual({ released: ['lyra'], failed: false });
      expect(await reload(env.id)).toMatchObject({ usage: 'free' });
    });

    it('menos de 30 s depois da última conferência: não consulta de novo', async () => {
      await setup();
      prs(merged(), open());
      await now_();
      advance(29_000);
      fakePullRequests.calls = [];

      expect(await now_()).toEqual(NOTHING);
      expect(fakePullRequests.calls).toEqual([]);
    });

    it('dois pedidos ao mesmo tempo: uma consulta por branch', async () => {
      await setup();
      prs(merged(), merged());

      const outcomes = await Promise.all([now_(), now_()]);

      expect(outcomes.flatMap((outcome) => outcome.released)).toEqual(['lyra']);
      expect(fakePullRequests.calls).toHaveLength(2);
    });

    it('plataforma fora do ar: avisa a falha e não libera', async () => {
      const { env } = await setup();
      prs(merged(), merged());
      fakePullRequests.down = true;

      expect(await now_()).toEqual({ released: [], failed: true });
      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
    });

    it('pedido logo depois de uma falha: continua avisando, sem consultar de novo', async () => {
      await setup();
      prs(merged(), merged());
      fakePullRequests.down = true;
      await now_();
      advance(29_000);
      fakePullRequests.calls = [];

      expect(await now_()).toEqual({ released: [], failed: true });
      expect(fakePullRequests.calls).toEqual([]);
    });

    it('outra instância conferindo: diz que não conferiu', async () => {
      await setup();
      prs(merged(), merged());
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { releaseClaimUntil: new Date(now.getTime() + 5 * MINUTE) },
      });

      expect(await now_()).toEqual({ released: [], failed: true });
      expect(fakePullRequests.calls).toEqual([]);
    });

    it('token recusado ao abrir a conexão também é falha', async () => {
      await setup();
      await prisma.connection.updateMany({
        where: { teamId: teams.a.team.id },
        data: { credentialCipher: 'ilegível' },
      });

      expect(await now_()).toEqual({ released: [], failed: true });
    });

    it('regra desligada: vazio, sem consulta', async () => {
      await setup();
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { releaseOnMerge: false },
      });

      expect(await now_()).toEqual(NOTHING);
      expect(fakePullRequests.calls).toEqual([]);
    });

    it('a equipe precisa ser a dona do projeto', async () => {
      await setup();
      prs(merged(), merged());

      expect(await release.releaseNow(teams.b.team.id, teams.a.project.id)).toEqual(NOTHING);
      expect(fakePullRequests.calls).toEqual([]);
    });
  });
});
