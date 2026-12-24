import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { apiErrorSchema, boardSchema, type EnvironmentView } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-11-29T12:00:00.000Z');
const SINCE = new Date('2026-11-27T09:30:00.000Z');
const PROJECT_NOT_FOUND = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };

// O `pg` que o adapter do Prisma usa. Todo SQL que a API envia passa por este `query`.
const { Client } = jest.requireActual<{
  Client: { prototype: { query: (...args: unknown[]) => unknown } };
}>(require.resolve('pg', { paths: [dirname(require.resolve('@prisma/adapter-pg'))] }));

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('board do projeto', () => {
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
        .overrideProvider(CLOCK)
        .useValue({ now: () => NOW }),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (slug = teams.a.project.slug) => `/projects/${slug}/board`;

  /** O board como a tela o recebe: 200, no contrato e sem nenhum campo a mais. */
  async function board(person: Person = teams.a.member, slug?: string) {
    const response = await send(person, 'get', path(slug));

    expect(response.status).toBe(200);
    // O schema descarta campos a mais: a comparação pega os que sobrarem.
    expect(response.body).toStrictEqual(boardSchema.parse(response.body));
    return boardSchema.parse(response.body);
  }

  async function onlyEnvironment(): Promise<EnvironmentView> {
    const { environments } = await board();

    expect(environments).toHaveLength(1);
    return environments[0]!;
  }

  function addService(
    name: string,
    order: number,
    extra: { baseBranch?: string; projectId?: string } = {},
  ) {
    return prisma.service.create({
      data: { projectId: teams.a.project.id, name, order, baseBranch: 'main', ...extra },
    });
  }

  function addEnvironment(
    name: string,
    slug: string,
    extra: Partial<Prisma.EnvironmentUncheckedCreateInput> = {},
  ) {
    return prisma.environment.create({
      data: { projectId: teams.a.project.id, name, slug, type: 'internal', ...extra },
    });
  }

  function addBranch(
    environment: { id: string },
    service: { id: string },
    branch: string | null,
    extra: { deployedAt?: Date; branchOrigin?: 'manual' | 'code' | 'tracker' } = {},
  ) {
    return prisma.environmentService.create({
      data: { environmentId: environment.id, serviceId: service.id, branch, ...extra },
    });
  }

  const updateProject = (data: Prisma.ProjectUpdateInput) =>
    prisma.project.update({ where: { id: teams.a.project.id }, data });

  const addProject = (slug: string) =>
    prisma.project.create({ data: { teamId: teams.a.team.id, name: slug, slug } });

  it('devolve só os ambientes ativos, por nome (pt-BR)', async () => {
    const lyra = await addProject('lyra');
    await addEnvironment('vega', 'vega');
    await addEnvironment('Átrio', 'atrio', {
      type: 'external',
      pipelineEnvironment: 'homolog-atrio',
      version: 3,
    });
    await addEnvironment('Hydra', 'hydra', { type: 'base' });
    await addEnvironment('Antigo', 'antigo', { archivedAt: NOW });
    await addEnvironment('Alheio', 'alheio', { projectId: teams.b.project.id });
    await addEnvironment('Vizinho', 'vizinho', { projectId: lyra.id });

    const { environments, generatedAt } = await board();

    expect(generatedAt).toBe(NOW.toISOString());
    expect(environments.map((environment) => environment.name)).toEqual(['Átrio', 'Hydra', 'vega']);
    expect(environments[0]).toMatchObject({
      slug: 'atrio',
      type: 'external',
      pipelineEnvironment: 'homolog-atrio',
      version: 3,
    });
  });

  it('projeto sem ambientes devolve lista vazia', async () => {
    await addService('web', 0);

    await expect(board()).resolves.toEqual({ environments: [], generatedAt: NOW.toISOString() });
  });

  it('um ambiente recém-criado, num projeto sem serviços, sai com tudo vazio', async () => {
    const atlas = await addEnvironment('Atlas', 'atlas', { usageSince: SINCE });

    await expect(onlyEnvironment()).resolves.toEqual({
      id: atlas.id,
      slug: 'atlas',
      name: 'Atlas',
      type: 'internal',
      pipelineEnvironment: null,
      version: 0,
      status: 'livre',
      statusSince: SINCE.toISOString(),
      usage: 'free',
      ticket: null,
      dev: null,
      devDetected: null,
      qa: null,
      services: [],
      mainServiceId: null,
      lastDeployAt: null,
      consistency: null,
      ticketNotice: null,
      reservation: null,
      reservedDeployAt: null,
      block: null,
    });
  });

  it('traz todos os serviços na ordem, com branch null onde não há registro', async () => {
    const batch = await addService('batch', 2);
    const web = await addService('web', 0);
    const api = await addService('api', 1, { baseBranch: 'master' });
    const lyra = await addProject('lyra');
    const foreign = await addService('alheio', 0, { projectId: teams.b.project.id });
    const neighbour = await addService('vizinho', 0, { projectId: lyra.id });
    const atlas = await addEnvironment('Atlas', 'atlas');
    await addBranch(atlas, api, 'feat/atl-12', { deployedAt: SINCE, branchOrigin: 'code' });
    // Branch vazia é o mesmo que nenhuma.
    await addBranch(atlas, batch, '');
    // Linhas que ligam o meu ambiente a serviços de outros projetos: ficam de fora de tudo.
    await addBranch(atlas, foreign, 'segredo/alheio', { deployedAt: NOW });
    await addBranch(atlas, neighbour, 'segredo/vizinho', { deployedAt: NOW });

    const environment = await onlyEnvironment();

    const empty = { branch: null, deployedAt: null, origin: 'manual', detected: null };
    expect(environment.services).toEqual([
      { serviceId: web.id, name: 'web', baseBranch: 'main', order: 0, ...empty },
      {
        serviceId: api.id,
        name: 'api',
        baseBranch: 'master',
        order: 1,
        branch: 'feat/atl-12',
        deployedAt: SINCE.toISOString(),
        origin: 'code',
        detected: null,
      },
      { serviceId: batch.id, name: 'batch', baseBranch: 'main', order: 2, ...empty },
    ]);
    expect(environment.mainServiceId).toBe(api.id);
    expect(environment.lastDeployAt).toBe(SINCE.toISOString());
    expect(environment.consistency).toEqual({ total: 1, alinhados: 1, divergentes: [] });
  });

  it('ticket, Dev e QA saem com origem, e vazios como null', async () => {
    await addEnvironment('Atlas', 'atlas', {
      ticketKey: 'ATL-12',
      ticketTitle: 'Filtros do relatório',
      ticketStatus: 'Em teste',
      ticketOrigin: 'tracker',
      devName: 'Dev Acme',
      devOrigin: 'code',
      qaName: 'QA Acme',
    });
    // Um campo preenchido basta para existir ticket.
    await addEnvironment('Lyra', 'lyra', { ticketTitle: 'Só o título' });
    // Sem os três campos não há ticket, e sem nome não há pessoa, qualquer que seja a origem.
    await addEnvironment('Vega', 'vega', {
      ticketKey: '',
      ticketOrigin: 'tracker',
      devName: '',
      devOrigin: 'code',
      qaOrigin: 'tracker',
    });

    const [atlas, lyra, vega] = (await board()).environments;

    expect(atlas).toMatchObject({
      ticket: {
        key: 'ATL-12',
        title: 'Filtros do relatório',
        status: 'Em teste',
        origin: 'tracker',
      },
      dev: { name: 'Dev Acme', origin: 'code' },
      qa: { name: 'QA Acme', origin: 'manual' },
    });
    expect(lyra!.ticket).toEqual({
      key: null,
      title: 'Só o título',
      status: null,
      origin: 'manual',
    });
    expect(vega).toMatchObject({ ticket: null, dev: null, qa: null });
  });

  it('status segue o uso, com statusSince igual a usageSince', async () => {
    await addEnvironment('Atlas', 'atlas', { usage: 'in_use', usageSince: SINCE });
    await addEnvironment('Vega', 'vega', { usage: 'free', usageSince: NOW });

    const { environments } = await board();

    expect(environments).toMatchObject([
      { status: 'uso', usage: 'in_use', statusSince: SINCE.toISOString() },
      { status: 'livre', usage: 'free', statusSince: NOW.toISOString() },
    ]);
    // Reserva e bloqueio chegam com as próximas histórias.
    for (const environment of environments) {
      expect(environment).toMatchObject({ reservation: null, block: null });
    }
  });

  it('lastDeployAt é o maior deployedAt', async () => {
    const services = [
      await addService('web', 0),
      await addService('api', 1),
      await addService('batch', 2),
    ];
    const atlas = await addEnvironment('Atlas', 'atlas');
    const latest = new Date('2026-11-28T18:00:00.000Z');
    await addBranch(atlas, services[0]!, 'main', { deployedAt: SINCE });
    // O deploy conta mesmo sem a branch registrada.
    await addBranch(atlas, services[1]!, null, { deployedAt: latest });
    await addBranch(atlas, services[2]!, 'main');

    await expect(onlyEnvironment()).resolves.toMatchObject({
      lastDeployAt: latest.toISOString(),
    });
  });

  describe('consistência', () => {
    // `web` e `api` combinam pelo ticket do padrão do projeto; `batch` fica fora.
    async function diverging() {
      const web = await addService('web', 0);
      const api = await addService('api', 1);
      const batch = await addService('batch', 2);
      const atlas = await addEnvironment('Atlas', 'atlas', { ticketKey: 'vega_7' });
      await addBranch(atlas, web, 'solta');
      await addBranch(atlas, api, 'feat/vega_7-tela');
      await addBranch(atlas, batch, 'fix/VEGA_7-fila');
      return { web, api, batch };
    }

    it('calcula a divergência com o padrão de ticket do projeto', async () => {
      await updateProject({ ticketRegex: String.raw`VEGA_\d+` });
      const { api } = await diverging();

      await expect(onlyEnvironment()).resolves.toMatchObject({
        mainServiceId: api.id,
        consistency: { total: 3, alinhados: 2, divergentes: ['web'] },
      });
    });

    it('com outro padrão, as mesmas branches não combinam', async () => {
      const { web } = await diverging();

      await expect(onlyEnvironment()).resolves.toMatchObject({
        mainServiceId: web.id,
        consistency: { total: 3, alinhados: 1, divergentes: ['api', 'batch'] },
      });
    });

    it('validação desligada: consistency null e mainServiceId preenchido', async () => {
      await updateProject({ ticketRegex: String.raw`VEGA_\d+`, validateConsistency: false });
      const { api } = await diverging();

      await expect(onlyEnvironment()).resolves.toMatchObject({
        mainServiceId: api.id,
        consistency: null,
      });
    });

    it('sem nenhuma branch, consistency e mainServiceId são null', async () => {
      await addService('web', 0);
      await addEnvironment('Atlas', 'atlas');

      await expect(onlyEnvironment()).resolves.toMatchObject({
        mainServiceId: null,
        consistency: null,
      });
    });

    // Um padrão gravado por fora das Configurações não pode derrubar o board.
    it('padrão inválido no banco: o board responde, agrupando por nome e base', async () => {
      await updateProject({ ticketRegex: '(' });
      await diverging();

      await expect(onlyEnvironment()).resolves.toMatchObject({
        consistency: { total: 3, alinhados: 1, divergentes: ['api', 'batch'] },
      });
    });
  });

  describe('aviso de ticket (fase 2, história 19)', () => {
    it('ambiente com ticket: aponta o serviço em outro ticket, mesmo com a validação desligada', async () => {
      await updateProject({ validateConsistency: false });
      const web = await addService('web', 0);
      const api = await addService('api', 1);
      const batch = await addService('batch', 2);
      const atlas = await addEnvironment('Atlas', 'atlas', { ticketKey: 'acme-1' });
      await addBranch(atlas, web, 'feat/ACME-1-tela');
      await addBranch(atlas, api, 'feat/ACME-2');
      // Na própria base, o serviço é neutro.
      await addBranch(atlas, batch, 'main');

      await expect(onlyEnvironment()).resolves.toMatchObject({
        ticketNotice: { kind: 'other', tickets: [{ key: 'ACME-2', services: ['api'] }] },
      });
    });

    it('ambiente sem ticket e serviços em tickets diferentes: aviso de vários', async () => {
      const web = await addService('web', 0);
      const api = await addService('api', 1);
      const atlas = await addEnvironment('Atlas', 'atlas');
      await addBranch(atlas, web, 'feat/ACME-1');
      await addBranch(atlas, api, 'feat/ACME-2');

      await expect(onlyEnvironment()).resolves.toMatchObject({
        ticketNotice: {
          kind: 'several',
          tickets: [
            { key: 'ACME-1', services: ['web'] },
            { key: 'ACME-2', services: ['api'] },
          ],
        },
      });
    });

    it('tudo no ticket do ambiente: sem aviso', async () => {
      const web = await addService('web', 0);
      const atlas = await addEnvironment('Atlas', 'atlas', { ticketKey: 'ACME-1' });
      await addBranch(atlas, web, 'feat/ACME-1');

      await expect(onlyEnvironment()).resolves.toMatchObject({ ticketNotice: null });
    });
  });

  it('o número de consultas não cresce com o de ambientes', async () => {
    const services = [await addService('web', 0), await addService('api', 1)];

    async function addFull(index: number) {
      const environment = await addEnvironment(`Atlas ${index}`, `atlas-${index}`);
      for (const service of services) await addBranch(environment, service, 'main');
    }

    async function countQueries(expected: number): Promise<number> {
      const query = jest.spyOn(Client.prototype, 'query');
      const { environments } = await board();
      const count = query.mock.calls.length;
      query.mockRestore();

      expect(environments).toHaveLength(expected);
      return count;
    }

    await addFull(1);
    const withOne = await countQueries(1);
    for (let index = 2; index <= 12; index += 1) await addFull(index);
    const withMany = await countQueries(12);

    // Maior que zero: prova que o contador está ligado ao driver que a API usa.
    expect(withOne).toBeGreaterThan(0);
    expect(withMany).toBe(withOne);
  });

  describe('isolamento', () => {
    it.each(['a', 'b'] as const)(
      'a equipe %s recebe 404 no board da outra e num endereço inexistente',
      async (own) => {
        const me = teams[own];
        const other = teams[own === 'a' ? 'b' : 'a'];
        await addEnvironment('Atlas', 'atlas', { projectId: other.project.id });

        for (const slug of [other.project.slug, 'nao-existe']) {
          for (const person of [me.admin, me.member]) {
            const response = await send(person, 'get', path(slug));

            expect([slug, response.status]).toEqual([slug, 404]);
            expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
          }
        }
      },
    );

    it('projeto arquivado responde 404', async () => {
      await addEnvironment('Atlas', 'atlas');
      await updateProject({ archivedAt: NOW });

      const response = await send(teams.a.member, 'get', path());

      expect(response.status).toBe(404);
      expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
    });

    it('slug inválido responde 404 sem chegar ao banco', async () => {
      const find = jest.spyOn(prisma.project, 'findFirst');

      for (const slug of ['Maiuscula', 'a', '%00', 'a'.repeat(200)]) {
        const response = await send(teams.a.member, 'get', path(slug));

        expect([slug, response.status]).toEqual([slug, 404]);
        expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      }
      expect(find).not.toHaveBeenCalled();
    });

    it('com o mesmo slug nas duas equipes, nada da outra aparece', async () => {
      // Os dados da outra equipe são gravados antes: uma busca sem filtro os acharia primeiro.
      await prisma.project.update({
        where: { id: teams.b.project.id },
        data: { slug: teams.a.project.slug },
      });
      const theirService = await addService('alheio', 0, { projectId: teams.b.project.id });
      const theirs = await addEnvironment('Alheio', 'atlas', { projectId: teams.b.project.id });
      await addBranch(theirs, theirService, 'segredo/alheio', { deployedAt: NOW });
      const myService = await addService('web', 0);
      const mine = await addEnvironment('Atlas', 'atlas');

      const { environments } = await board();

      expect(environments).toHaveLength(1);
      expect(environments[0]).toMatchObject({ id: mine.id, name: 'Atlas', lastDeployAt: null });
      expect(environments[0]!.services).toMatchObject([{ serviceId: myService.id }]);
    });

    it('nada de outro projeto da mesma equipe aparece', async () => {
      const lyra = await addProject('lyra');
      const theirService = await addService('vizinho', 0, { projectId: lyra.id });
      const theirs = await addEnvironment('Vizinho', 'vizinho', { projectId: lyra.id });
      await addBranch(theirs, theirService, 'segredo/vizinho');
      await addEnvironment('Atlas', 'atlas');

      const { environments } = await board();

      expect(environments).toMatchObject([{ name: 'Atlas', services: [] }]);
      await expect(board(teams.a.member, 'lyra')).resolves.toMatchObject({
        environments: [{ name: 'Vizinho', services: [{ name: 'vizinho' }] }],
      });
    });
  });

  describe('acesso', () => {
    it('admins e membros veem o board', async () => {
      await addEnvironment('Atlas', 'atlas');

      for (const person of [teams.a.admin, teams.a.member]) {
        expect((await board(person)).environments).toHaveLength(1);
      }
    });

    it('sem token responde 401 e quem não é membro, 403', async () => {
      await addEnvironment('Atlas', 'atlas');
      const outsider = { ...teams.a.member, supabaseId: randomUUID() };

      const anonymous = await request(app.getHttpServer()).get(path());
      const stranger = await send(outsider, 'get', path());

      expect([anonymous.status, stranger.status]).toEqual([401, 403]);
      expect(JSON.stringify([anonymous.body, stranger.body])).not.toContain('Atlas');
    });
  });
});
