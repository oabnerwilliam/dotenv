import {
  apiErrorSchema,
  ENVIRONMENT_LIMIT,
  environmentImportResultSchema,
  environmentSuggestionsSchema,
  SERVICE_LIMIT,
  serviceImportResultSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeCalls, fakeEnvironments, fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('importação de serviços e ambientes', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;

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
        .useValue(async () => ['203.0.113.10']),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    fakeEnvironments.byRepository = {};
    fakeEnvironments.failing.clear();
    fakeEnvironments.slow.clear();
    fakeEnvironments.calls = [];
    fakeEnvironments.running = 0;
    fakeEnvironments.peak = 0;
    fakeEnvironments.delayMs = 0;
    fakeCalls.listRepositories = 0;
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const base = (slug = teams.a.project.slug) => `/projects/${slug}/import`;

  async function connect(token = 'valido', team: Teams['a'] = teams.a) {
    const created = await send(team.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código',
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

  const addService = (name: string, repo: string | null, order = 0, team: Teams['a'] = teams.a) =>
    prisma.service.create({
      data: {
        projectId: team.project.id,
        name,
        repositoryExternalId: repo,
        repositoryUrl: repo ? `https://git.acme.example/${repo}` : null,
        baseBranch: 'main',
        order,
      },
    });

  const addEnvironment = (name: string, pipelineEnvironment: string | null = null) =>
    prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name,
        slug: name.toLowerCase(),
        type: 'internal',
        pipelineEnvironment,
      },
    });

  describe('serviços', () => {
    it('cria os escolhidos com os dados da plataforma, não os do corpo', async () => {
      await connect();
      const res = await send(teams.a.member, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui', 'acme/atlas-server'],
      });
      expect(res.status).toBe(201);
      const body = serviceImportResultSchema.parse(res.body);
      expect(body.skipped).toEqual([]);
      expect(body.created.map((s) => s.name)).toEqual(['atlas-ui', 'atlas-server']);
      expect(body.created[0]).toMatchObject({
        repositoryExternalId: 'acme/atlas-ui',
        repositoryUrl: 'https://git.acme.example/acme/atlas-ui',
        baseBranch: 'main',
        order: 0,
      });
      expect(body.created[1]?.order).toBe(1);
      await expect(prisma.service.count()).resolves.toBe(2);
    });

    it('ignora o repositório que já é serviço e segue com os outros', async () => {
      await connect();
      await addService('ui', 'acme/atlas-ui');
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui', 'acme/atlas-server'],
      });
      expect(res.status).toBe(201);
      expect(res.body.skipped).toEqual(['acme/atlas-ui']);
      expect(res.body.created).toHaveLength(1);
      await expect(prisma.service.count()).resolves.toBe(2);
    });

    it('compara o caminho sem diferenciar maiúsculas ao ignorar quem já é serviço', async () => {
      await connect();
      await addService('ui', 'ACME/Atlas-UI');
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      expect(res.status).toBe(201);
      expect(res.body.skipped).toEqual(['acme/atlas-ui']);
      await expect(prisma.service.count()).resolves.toBe(1);
    });

    it('dá outro nome quando o do repositório já está em uso', async () => {
      await connect();
      await addService('atlas-ui', null);
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      expect(res.status).toBe(201);
      expect(res.body.created[0].name).toBe('atlas-ui 2');
    });

    it('recusa tudo se um repositório não está na lista da plataforma', async () => {
      await connect();
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui', 'acme/inventado'],
      });
      expect(res.status).toBe(400);
      expect(apiErrorSchema.parse(res.body).code).toBe('VALIDATION');
      await expect(prisma.service.count()).resolves.toBe(0);
    });

    it('recusa quando a lista da plataforma veio incompleta e não tem o repositório', async () => {
      await connect('incompleto');
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-server'],
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/incompleta/);
      await expect(prisma.service.count()).resolves.toBe(0);
    });

    it('recusa tudo se passar do limite de serviços', async () => {
      await connect();
      for (let i = 0; i < SERVICE_LIMIT - 1; i += 1) await addService(`s${i}`, null, i);
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui', 'acme/atlas-server'],
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain(String(SERVICE_LIMIT));
      await expect(prisma.service.count()).resolves.toBe(SERVICE_LIMIT - 1);
    });

    it('sem conexão de código, avisa com conflito', async () => {
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/conexão de código/);
    });

    it('a plataforma recusando o token vira mensagem sem expor nada', async () => {
      await connect('invalido');
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).not.toContain('invalido');
    });

    it('valida o corpo', async () => {
      await connect();
      const res = await send(teams.a.admin, 'post', `${base()}/services`, { repositories: [] });
      expect(res.status).toBe(400);
    });
  });

  describe('sugestão de ambientes', () => {
    it('une os ambientes dos serviços sem repetir e marca os que já existem', async () => {
      await connect();
      await addService('ui', 'acme/atlas-ui', 0);
      await addService('server', 'acme/atlas-server', 1);
      await addService('docs', null, 2);
      fakeEnvironments.byRepository = {
        'acme/atlas-ui': ['homolog', 'Producao'],
        'acme/atlas-server': ['homolog', 'sandbox'],
      };
      await addEnvironment('Homologação', 'HOMOLOG');
      await addEnvironment('sandbox');

      const res = await send(teams.a.member, 'get', `${base()}/environments`);
      expect(res.status).toBe(200);
      const body = environmentSuggestionsSchema.parse(res.body);
      expect(body.failed).toEqual([]);
      expect(body.environments).toEqual([
        { name: 'homolog', services: ['ui', 'server'], imported: true },
        { name: 'Producao', services: ['ui'], imported: false },
        { name: 'sandbox', services: ['server'], imported: true },
      ]);
      // O serviço sem repositório nunca é consultado.
      expect(fakeEnvironments.calls.sort()).toEqual(['acme/atlas-server', 'acme/atlas-ui']);
    });

    it('um serviço que falha entra em `failed` e não derruba a lista', async () => {
      await connect();
      await addService('ui', 'acme/atlas-ui', 0);
      await addService('server', 'acme/atlas-server', 1);
      fakeEnvironments.byRepository = { 'acme/atlas-ui': ['homolog'] };
      fakeEnvironments.failing.add('acme/atlas-server');

      const res = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(res.status).toBe(200);
      expect(res.body.failed).toEqual(['server']);
      expect(res.body.environments.map((e: { name: string }) => e.name)).toEqual(['homolog']);
    });

    // O tempo é o real (15 s): o fake responde só depois do limite, e a lista não pode esperar.
    it('uma plataforma que não responde em 15 s vira `failed`, sem travar os outros serviços', async () => {
      await connect();
      await addService('ui', 'acme/atlas-ui', 0);
      await addService('lenta', 'acme/atlas-lenta', 1);
      fakeEnvironments.byRepository = { 'acme/atlas-ui': ['homolog'], 'acme/atlas-lenta': ['qa'] };
      fakeEnvironments.slow.add('acme/atlas-lenta');

      const started = Date.now();
      const res = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(res.status).toBe(200);
      expect(Date.now() - started).toBeGreaterThanOrEqual(14_900);
      expect(Date.now() - started).toBeLessThan(25_000);
      expect(res.body.failed).toEqual(['lenta']);
      expect(res.body.environments.map((e: { name: string }) => e.name)).toEqual(['homolog']);
    }, 40_000);

    it('conta como ignorados os nomes que não servem de nome de ambiente', async () => {
      await connect();
      await addService('ui', 'acme/atlas-ui');
      fakeEnvironments.byRepository = { 'acme/atlas-ui': ['homolog', 'x'.repeat(41), 'a\u0000b'] };
      const res = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(res.body.environments.map((e: { name: string }) => e.name)).toEqual(['homolog']);
      expect(res.body.ignored).toBe(2);
    });

    it('consulta no máximo três serviços ao mesmo tempo', async () => {
      await connect();
      for (let i = 0; i < 8; i += 1) await addService(`s${i}`, `acme/r${i}`, i);
      fakeEnvironments.delayMs = 15;
      const res = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(res.status).toBe(200);
      expect(fakeEnvironments.calls).toHaveLength(8);
      expect(fakeEnvironments.peak).toBeLessThanOrEqual(3);
    });

    it('sem conexão de código ou sem serviço com repositório, responde com mensagem clara', async () => {
      const semConexao = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(semConexao.status).toBe(409);
      await connect();
      await addService('docs', null);
      const semRepositorio = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(semRepositorio.status).toBe(409);
      expect(semRepositorio.body.message).toMatch(/repositório/);
    });

    it('um token recusado em todos os serviços vira conflito, não lista vazia', async () => {
      await connect('invalido');
      await addService('ui', 'acme/atlas-ui');
      const res = await send(teams.a.admin, 'get', `${base()}/environments`);
      expect(res.status).toBe(409);
    });
  });

  describe('criação de ambientes', () => {
    const item = (name: string, type = 'internal') => ({
      name,
      type,
      pipelineEnvironment: name,
    });

    it('cria os escolhidos, com o tipo de cada um, e um evento por ambiente', async () => {
      const res = await send(teams.a.member, 'post', `${base()}/environments`, {
        items: [item('homolog'), item('producao', 'external')],
      });
      expect(res.status).toBe(201);
      const body = environmentImportResultSchema.parse(res.body);
      expect(body.created).toMatchObject([
        { name: 'homolog', slug: 'homolog', type: 'internal', pipelineEnvironment: 'homolog' },
        { name: 'producao', slug: 'producao', type: 'external', pipelineEnvironment: 'producao' },
      ]);
      const events = await prisma.event.findMany();
      expect(events).toHaveLength(2);
      expect(events.every((e) => e.type === 'environment_created')).toBe(true);
      expect(events.every((e) => e.actorId === teams.a.member.id)).toBe(true);
    });

    it('recusa tudo se um nome já existe, sem criar nenhum', async () => {
      await addEnvironment('Homologação');
      const res = await send(teams.a.admin, 'post', `${base()}/environments`, {
        items: [item('novo'), item('homologação')],
      });
      expect(res.status).toBe(409);
      await expect(prisma.environment.count()).resolves.toBe(1);
      await expect(prisma.event.count()).resolves.toBe(0);
    });

    it('recusa tudo se passar do limite de ambientes ativos', async () => {
      for (let i = 0; i < ENVIRONMENT_LIMIT - 1; i += 1) await addEnvironment(`e${i}`);
      const res = await send(teams.a.admin, 'post', `${base()}/environments`, {
        items: [item('a1'), item('a2')],
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain(String(ENVIRONMENT_LIMIT));
      await expect(prisma.environment.count()).resolves.toBe(ENVIRONMENT_LIMIT - 1);
    });

    it('valida o corpo (tipo inválido, lista vazia)', async () => {
      const bad = await send(teams.a.admin, 'post', `${base()}/environments`, {
        items: [item('x', 'outro')],
      });
      expect(bad.status).toBe(400);
      const empty = await send(teams.a.admin, 'post', `${base()}/environments`, { items: [] });
      expect(empty.status).toBe(400);
    });
  });

  describe('isolamento entre equipes', () => {
    it('projeto de outra equipe não existe, em nenhuma rota', async () => {
      await connect();
      const other = teams.b.project.slug;
      const calls = [
        send(teams.a.admin, 'get', `${base(other)}/environments`),
        send(teams.a.admin, 'post', `${base(other)}/environments`, {
          items: [{ name: 'x', type: 'internal', pipelineEnvironment: null }],
        }),
        send(teams.a.admin, 'post', `${base(other)}/services`, { repositories: ['acme/atlas-ui'] }),
      ];
      for (const res of await Promise.all(calls)) expect(res.status).toBe(404);
      await expect(prisma.service.count()).resolves.toBe(0);
      await expect(prisma.environment.count()).resolves.toBe(0);
      expect(fakeEnvironments.calls).toEqual([]);
    });

    it('usa só a conexão do projeto da própria equipe', async () => {
      await connect('invalido', teams.b);
      await connect('valido', teams.a);
      const res = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      expect(res.status).toBe(201);
    });

    // O banco aceita ligar ao projeto a conexão de outra equipe (a chave estrangeira só olha o
    // id): a defesa é abrir a conexão com a equipe do projeto. A da Vega é válida, então, se a
    // importação a abrisse, a plataforma responderia.
    it('conexão de código de outra equipe ligada ao projeto por engano: 404 e a plataforma nem é chamada', async () => {
      const theirs = await send(teams.b.admin, 'post', '/connections', {
        kind: 'code',
        provider: 'falsa_codigo',
        name: 'Código da Vega',
        baseUrl: null,
        token: 'valido',
      });
      expect(theirs.status).toBe(201);
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { codeConnectionId: theirs.body.id },
      });
      await addService('api', 'acme/atlas-server');
      fakeEnvironments.byRepository['acme/atlas-server'] = ['lyra'];

      const services = await send(teams.a.admin, 'post', `${base()}/services`, {
        repositories: ['acme/atlas-ui'],
      });
      const environments = await send(teams.a.admin, 'get', `${base()}/environments`);

      expect(services.status).toBe(404);
      expect(environments.status).toBe(404);
      expect(fakeCalls.listRepositories).toBe(0);
      expect(fakeEnvironments.calls).toEqual([]);
      await expect(prisma.service.count()).resolves.toBe(1);
    });
  });
});
