import { randomUUID } from 'node:crypto';
import { apiErrorSchema, serviceListSchema, serviceSchema, SERVICE_LIMIT } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { ProjectsService } from '../src/projects/projects.service';
import { createApp } from './create-app';
import { apiClient, type Method } from './support/api-client';
import { createTestAuth } from './support/auth';
import { raceUnderProjectLock } from './support/hold-team-lock';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const PROJECT_NOT_FOUND = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };
const SERVICE_NOT_FOUND = { code: 'NOT_FOUND', message: 'Serviço não encontrado.' };
const TAKEN = 'Já existe um serviço com este nome.';
const NAME_TAKEN = { code: 'CONFLICT', message: TAKEN, fields: { name: TAKEN } };
const LIMIT = { code: 'VALIDATION', message: 'Um projeto pode ter no máximo 50 serviços.' };
const CHANGED = {
  code: 'STATE_CHANGED',
  message: 'A lista de serviços mudou. Confira e tente de novo.',
};
const BUSY = { code: 'CONFLICT', message: 'Outra alteração está em andamento. Tente de novo.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('serviços do projeto', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) => builder.overrideProvider(JWKS).useValue(auth.jwks));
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
  const base = (slug = teams.a.project.slug) => `/projects/${slug}/services`;
  const body = (name: string, extra: object = {}) => ({
    name,
    repositoryExternalId: null,
    repositoryUrl: null,
    baseBranch: 'main',
    // Só a edição usa a versão; a criação a ignora.
    version: 0,
    ...extra,
  });

  const list = (person: Person = teams.a.member, slug?: string) => send(person, 'get', base(slug));
  const create = (name: string, extra: object = {}) =>
    send(teams.a.member, 'post', base(), body(name, extra));
  const update = (id: string, input: object) =>
    send(teams.a.member, 'patch', `${base()}/${id}`, input);
  const remove = (id: string) => send(teams.a.member, 'delete', `${base()}/${id}`);
  const reorder = (ids: string[]) => send(teams.a.member, 'put', `${base()}/order`, { ids });

  /** As linhas como estão no banco, para provar que nada mudou. */
  const rows = () =>
    prisma.service.findMany({ orderBy: [{ projectId: 'asc' }, { order: 'asc' }, { id: 'asc' }] });

  function addService(name: string, order: number, projectId = teams.a.project.id) {
    return prisma.service.create({ data: { projectId, name, baseBranch: 'main', order } });
  }

  const addProject = (slug: string) =>
    prisma.project.create({ data: { teamId: teams.a.team.id, name: slug, slug } });

  const fill = (count: number) =>
    prisma.service.createMany({
      data: Array.from({ length: count }, (_, order) => ({
        projectId: teams.a.project.id,
        name: `servico-${order}`,
        baseBranch: 'main',
        order,
      })),
    });

  const namesOf = (response: { body: { name: string }[] }) =>
    response.body.map((service) => service.name);

  it('aceita o repositório mesmo sem conexão de código: a trava é só da tela, de propósito', async () => {
    // Tirar a conexão do projeto não apaga os repositórios dos serviços; por isso a API não os recusa.
    expect(teams.a.project.codeConnectionId).toBeNull();
    const res = await create('ui', { repositoryExternalId: 'acme/atlas-ui' });
    expect(res.status).toBe(201);
    expect(res.body.repositoryExternalId).toBe('acme/atlas-ui');
  });

  it('cria no fim da ordem e lista por ela', async () => {
    await expect(list()).resolves.toMatchObject({ status: 200, body: [] });

    const first = await create('  ui  ', {
      repositoryExternalId: ' acme/atlas-ui ',
      repositoryUrl: ' https://example.com/acme/atlas-ui ',
      baseBranch: ' main ',
    });
    await create('server', { repositoryExternalId: '', repositoryUrl: '' });
    await create('batch', { order: 0, projectId: teams.b.project.id });

    expect(first.status).toBe(201);
    // O schema descarta campos a mais: a comparação pega os que sobrarem.
    expect(first.body).toEqual(serviceSchema.parse(first.body));
    expect(first.body).toMatchObject({
      name: 'ui',
      repositoryExternalId: 'acme/atlas-ui',
      repositoryUrl: 'https://example.com/acme/atlas-ui',
      baseBranch: 'main',
      order: 0,
    });

    const response = await list();
    expect(response.status).toBe(200);
    expect(response.body).toEqual(serviceListSchema.parse(response.body));
    expect(response.body).toMatchObject([
      { name: 'ui', order: 0 },
      { name: 'server', repositoryExternalId: null, repositoryUrl: null, order: 1 },
      { name: 'batch', order: 2 },
    ]);
    await expect(prisma.service.count({ where: { projectId: teams.a.project.id } })).resolves.toBe(
      3,
    );
  });

  it('o novo entra depois do último, mesmo com lacuna na ordem', async () => {
    await addService('ui', 0);
    await addService('menu', 7);

    expect((await create('batch')).body).toMatchObject({ order: 8 });
  });

  it('corpo inválido responde 400 no campo e não grava', async () => {
    const response = await create('At\u0000las', { baseBranch: '' });

    expect(response.status).toBe(400);
    expect(Object.keys(apiErrorSchema.parse(response.body).fields ?? {}).sort()).toEqual([
      'baseBranch',
      'name',
    ]);
    await expect(rows()).resolves.toEqual([]);
  });

  describe('nome repetido sem diferenciar maiúsculas responde 409 no campo name', () => {
    it.each([
      ['ui', 'UI'],
      ['Relatórios', 'RELATÓRIOS'],
      // O mesmo acento escrito como letra seguida da marca.
      ['Relatórios', 'relatórios'],
    ])('ao criar: "%s" e "%s"', async (existing, repeated) => {
      await create(existing);
      const before = await rows();

      const response = await create(repeated);

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(NAME_TAKEN);
      await expect(rows()).resolves.toEqual(before);
    });

    it('ao editar', async () => {
      await addService('ui', 0);
      const server = await addService('server', 1);
      const before = await rows();

      const response = await update(server.id, body('Ui'));

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(NAME_TAKEN);
      await expect(rows()).resolves.toEqual(before);
    });

    it('mudar só a caixa do próprio nome funciona', async () => {
      const ui = await addService('ui', 0);

      const response = await update(ui.id, body('UI'));

      expect(response.status).toBe(200);
      await expect(rows()).resolves.toMatchObject([{ id: ui.id, name: 'UI' }]);
    });

    // Num `ILIKE`, `_` vale por um caractere qualquer e `%` por vários.
    it.each([
      ['api-v2', 'api_v2'],
      ['api-v2', 'api%'],
      ['api-v2', '%'],
    ])('"%s" não impede "%s"', async (existing, similar) => {
      await addService(existing, 0);
      const other = await addService('outro', 1);

      expect((await create(similar)).status).toBe(201);
      await prisma.service.deleteMany({ where: { name: similar } });
      expect((await update(other.id, body(similar))).status).toBe(200);
    });

    it('o mesmo nome pode existir em outro projeto', async () => {
      await addService('ui', 0, teams.b.project.id);
      const mine = await addProject('lyra');
      await addService('ui', 0, mine.id);

      expect((await create('ui')).status).toBe(201);
    });

    it('criações simultâneas com o mesmo nome: um 201 e os outros 409', async () => {
      const responses = await raceUnderProjectLock(
        teams.a.project.id,
        ['ui', 'UI', 'Ui'].map((name) => () => create(name)),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409]);
      await expect(prisma.service.count()).resolves.toBe(1);
    });
  });

  it('editar troca os três campos e mantém a ordem', async () => {
    const ui = await addService('ui', 3);

    const response = await update(ui.id, {
      name: 'menu',
      repositoryExternalId: 'acme/menu',
      repositoryUrl: null,
      baseBranch: 'master',
      order: 0,
      version: 0,
    });

    expect(response.status).toBe(200);
    const expected = {
      id: ui.id,
      name: 'menu',
      repositoryExternalId: 'acme/menu',
      repositoryUrl: null,
      baseBranch: 'master',
      order: 3,
      version: 1,
    };
    expect(response.body).toEqual(expected);
    await expect(rows()).resolves.toEqual([
      {
        ...expected,
        projectId: teams.a.project.id,
        deploysTriedAt: null,
        deploysSyncedAt: null,
        deploysError: null,
        deploysClaimUntil: null,
      },
    ]);
  });

  describe('versão', () => {
    const VERSION_CONFLICT = { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este serviço.' };

    it('a versão sobe a cada edição e a criação começa em zero', async () => {
      const created = await create('ui');
      expect(created.body.version).toBe(0);

      const first = await update(created.body.id, body('ui', { baseBranch: 'a' }));
      const second = await update(created.body.id, body('ui', { baseBranch: 'b', version: 1 }));

      expect([first.body.version, second.body.version]).toEqual([1, 2]);
    });

    it('versão velha responde 409, não grava e o que a outra pessoa salvou fica', async () => {
      const ui = await addService('ui', 0);
      // Duas pessoas abriram o serviço na versão 0; a primeira salvou.
      await update(ui.id, body('ui', { baseBranch: 'develop' }));
      const before = await rows();

      const response = await update(ui.id, body('outro nome', { baseBranch: 'master' }));

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(VERSION_CONFLICT);
      await expect(rows()).resolves.toEqual(before);
    });

    it('versão velha é recusada mesmo sem mudar nada, antes de conferir o nome', async () => {
      const ui = await addService('ui', 0);
      await addService('server', 1);
      await update(ui.id, body('ui', { baseBranch: 'develop' }));

      // O nome repetido também seria erro (409), mas o aviso de versão vem primeiro.
      const response = await update(ui.id, body('Server'));

      expect(apiErrorSchema.parse(response.body)).toEqual(VERSION_CONFLICT);
    });

    it('reordenar não muda a versão: quem abriu o formulário antes ainda grava', async () => {
      const ui = await addService('ui', 0);
      const server = await addService('server', 1);

      expect((await reorder([server.id, ui.id])).status).toBe(200);

      const response = await update(ui.id, body('ui', { baseBranch: 'develop' }));
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ order: 1, version: 1 });
    });

    it('duas edições ao mesmo tempo: uma passa e a outra recebe 409', async () => {
      const ui = await addService('ui', 0);

      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => update(ui.id, body('ui', { baseBranch: 'a' })),
        () => update(ui.id, body('ui', { baseBranch: 'b' })),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    });

    it.each([
      ['faltando', undefined],
      ['negativa', -1],
      ['quebrada', 1.5],
      ['texto', '0'],
    ])('versão %s responde 400 no campo version e não grava', async (_label, version) => {
      const ui = await addService('ui', 0);
      const before = await rows();

      const response = await update(ui.id, body('ui', { version }));

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'VALIDATION',
        fields: { version: expect.any(String) },
      });
      await expect(rows()).resolves.toEqual(before);
    });
  });

  describe('limite', () => {
    it('o 51º serviço responde 400', async () => {
      await fill(SERVICE_LIMIT - 1);
      expect((await create('ultimo')).status).toBe(201);

      const response = await create('demais');

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toEqual(LIMIT);
      await expect(prisma.service.count()).resolves.toBe(SERVICE_LIMIT);
    });

    it('com duas criações simultâneas no 50º lugar, só uma entra', async () => {
      await fill(SERVICE_LIMIT - 1);

      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => create('ui'),
        () => create('server'),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 400]);
      await expect(prisma.service.count()).resolves.toBe(SERVICE_LIMIT);
    });
  });

  describe('ordem', () => {
    const three = async () => [
      await addService('ui', 0),
      await addService('server', 1),
      await addService('batch', 2),
    ];

    it('ordenar grava a nova ordem', async () => {
      const [ui, server, batch] = await three();

      const response = await reorder([batch!.id, ui!.id, server!.id]);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(serviceListSchema.parse(response.body));
      expect(namesOf(response)).toEqual(['batch', 'ui', 'server']);
      expect(namesOf(await list())).toEqual(['batch', 'ui', 'server']);
      await expect(rows()).resolves.toMatchObject([
        { name: 'batch', order: 0 },
        { name: 'ui', order: 1 },
        { name: 'server', order: 2 },
      ]);
    });

    it('sem serviços, a lista vazia é aceita', async () => {
      await expect(reorder([])).resolves.toMatchObject({ status: 200, body: [] });
    });

    it('lista de ids desatualizada ou alheia responde 409 sem gravar', async () => {
      const [ui, server, batch] = await three();
      const theirs = await addService('ui', 0, teams.b.project.id);
      const lyra = await addProject('lyra');
      const sibling = await addService('ui', 0, lyra.id);
      const before = await rows();
      const ids = [batch!.id, server!.id, ui!.id];

      for (const wrong of [
        [],
        ids.slice(1),
        [...ids, randomUUID()],
        [...ids.slice(1), randomUUID()],
        [...ids.slice(1), theirs.id],
        [...ids.slice(1), sibling.id],
        [...ids, theirs.id],
      ]) {
        const response = await reorder(wrong);

        expect(response.status).toBe(409);
        expect(apiErrorSchema.parse(response.body)).toEqual(CHANGED);
      }
      await expect(rows()).resolves.toEqual(before);
    });

    it('id repetido responde 400', async () => {
      const [ui] = await three();

      expect((await reorder([ui!.id, ui!.id])).status).toBe(400);
    });

    it('ordenar enquanto outra pessoa remove não grava uma lista velha', async () => {
      const [ui, server, batch] = await three();

      const [removed, ordered] = await raceUnderProjectLock(teams.a.project.id, [
        () => remove(ui!.id),
        () => reorder([batch!.id, server!.id, ui!.id]),
      ]);

      expect(removed.status).toBe(200);
      // Quem passa primeiro pela trava é o banco que decide; as duas respostas são coerentes.
      expect([200, 409]).toContain(ordered.status);
      await expect(prisma.service.count()).resolves.toBe(2);
    });
  });

  it('remover apaga as branches registradas do serviço e mantém os ambientes', async () => {
    const { a } = teams;
    const ui = await addService('ui', 0);
    const server = await addService('server', 1);
    for (const slug of ['atlas', 'vega']) {
      const environment = await prisma.environment.create({
        data: { projectId: a.project.id, name: slug, slug, type: 'internal' },
      });
      await prisma.environmentService.createMany({
        data: [ui, server].map((service) => ({
          environmentId: environment.id,
          serviceId: service.id,
          branch: `feat/${service.name}`,
        })),
      });
    }

    const response = await remove(ui.id);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(serviceSchema.parse(ui));
    await expect(rows()).resolves.toEqual([server]);
    const branches = await prisma.environmentService.findMany();
    expect(branches.map((row) => row.serviceId)).toEqual([server.id, server.id]);
    await expect(prisma.environment.count()).resolves.toBe(2);
    // De novo, já não existe.
    expect(apiErrorSchema.parse((await remove(ui.id)).body)).toEqual(SERVICE_NOT_FOUND);
  });

  describe('travas', () => {
    it('trava presa além do prazo: 409 pede para tentar de novo e nada é gravado', async () => {
      const client = new Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM "projects" WHERE "id" = $1 FOR NO KEY UPDATE', [
          teams.a.project.id,
        ]);

        const response = await create('ui');

        expect(response.status).toBe(409);
        expect(apiErrorSchema.parse(response.body)).toEqual(BUSY);
      } finally {
        await client.query('ROLLBACK');
        await client.end();
      }
      await expect(rows()).resolves.toEqual([]);
    }, 15_000);

    // Arquivado entre a busca e a trava: quem recusa é o filtro da própria trava.
    it('projeto arquivado no meio do caminho: 404 e nada é gravado', async () => {
      const service = app.get(ProjectsService);
      const findOwned = service.findOwned.bind(service);
      jest.spyOn(service, 'findOwned').mockImplementationOnce(async (teamId, slug) => {
        const found = await findOwned(teamId, slug);
        await prisma.project.update({ where: { id: found.id }, data: { archivedAt: new Date() } });
        return found;
      });

      const response = await create('ui');

      expect(response.status).toBe(404);
      expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      await expect(rows()).resolves.toEqual([]);
    });
  });

  const routes = (slug: string, id: string) =>
    [
      ['get', base(slug), undefined],
      ['post', base(slug), body('invasor')],
      ['put', `${base(slug)}/order`, { ids: [id] }],
      ['patch', `${base(slug)}/${id}`, body('invasor')],
      ['delete', `${base(slug)}/${id}`, undefined],
    ] as [Method, string, object | undefined][];

  describe('isolamento', () => {
    it.each(['a', 'b'] as const)(
      'a equipe %s recebe 404 em todas as rotas do projeto da outra',
      async (own) => {
        const me = teams[own];
        const other = teams[own === 'a' ? 'b' : 'a'];
        const theirs = await addService('ui', 0, other.project.id);
        const before = await rows();

        for (const slug of [other.project.slug, 'nao-existe']) {
          for (const [method, path, input] of routes(slug, theirs.id)) {
            const response = await send(me.admin, method, path, input);

            expect([method, path, response.status]).toEqual([method, path, 404]);
            expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
          }
        }
        await expect(rows()).resolves.toEqual(before);
      },
    );

    it('o serviço de outro projeto ou equipe não é encontrado pelo meu', async () => {
      const { a, b } = teams;
      const theirs = await addService('ui', 0, b.project.id);
      const lyra = await addProject('lyra');
      const sibling = await addService('ui', 0, lyra.id);
      const before = await rows();

      for (const id of [theirs.id, sibling.id, randomUUID(), 'abc', '%00']) {
        for (const response of [
          await send(a.admin, 'patch', `${base()}/${id}`, body('invasor')),
          await send(a.admin, 'delete', `${base()}/${id}`),
        ]) {
          expect(response.status).toBe(404);
          expect(apiErrorSchema.parse(response.body)).toEqual(SERVICE_NOT_FOUND);
        }
      }
      await expect(rows()).resolves.toEqual(before);
    });

    it('projeto arquivado responde 404 em todas as rotas', async () => {
      const { a } = teams;
      const ui = await addService('ui', 0);
      await prisma.project.update({
        where: { id: a.project.id },
        data: { archivedAt: new Date() },
      });
      const before = await rows();

      for (const [method, path, input] of routes(a.project.slug, ui.id)) {
        const response = await send(a.member, method, path, input);

        expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      }
      await expect(rows()).resolves.toEqual(before);
    });

    it('id que não é uuid é recusado antes do banco', async () => {
      const find = jest.spyOn(prisma.project, 'findFirst');

      expect((await remove('abc')).status).toBe(404);

      expect(find).not.toHaveBeenCalled();
    });
  });

  describe('acesso', () => {
    it('sem token responde 401 e quem não é membro, 403', async () => {
      const ui = await addService('ui', 0);
      const before = await rows();
      const outsider = { ...teams.a.member, supabaseId: randomUUID() };

      for (const [method, path, input] of routes(teams.a.project.slug, ui.id)) {
        const anonymous = await request(app.getHttpServer())[method](path).send(input);
        const stranger = await send(outsider, method, path, input);

        expect([anonymous.status, stranger.status]).toEqual([401, 403]);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });
});
