import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  ENVIRONMENT_LIMIT,
  environmentListSchema,
  environmentSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { AppError } from '../src/common/app-error';
import { CLOCK } from '../src/common/clock';
import { EnvironmentsService } from '../src/environments/environments.service';
import { EventsService } from '../src/events/events.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient, type Method } from './support/api-client';
import { createTestAuth } from './support/auth';
import { raceUnderProjectLock } from './support/hold-team-lock';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-11-28T12:00:00.000Z');
const PROJECT_NOT_FOUND = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };
const ENVIRONMENT_NOT_FOUND = { code: 'NOT_FOUND', message: 'Ambiente não encontrado.' };
const TAKEN = 'Já existe um ambiente com este nome.';
const NAME_TAKEN = { code: 'CONFLICT', message: TAKEN, fields: { name: TAKEN } };
// Sem `fields`: não há campo do formulário que resolva.
const LIMIT_REACHED = {
  code: 'VALIDATION',
  message: 'Um projeto pode ter no máximo 50 ambientes.',
};

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('ambientes do projeto', () => {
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
  const base = (slug = teams.a.project.slug) => `/projects/${slug}/environments`;
  const body = (name: string, extra: object = {}) => ({
    name,
    type: 'internal',
    pipelineEnvironment: null,
    // Só a edição usa a versão; a criação a ignora.
    version: 0,
    ...extra,
  });

  const list = (person: Person = teams.a.member) => send(person, 'get', base());
  const create = (name: string, extra: object = {}) =>
    send(teams.a.member, 'post', base(), body(name, extra));
  const update = (env: string, input: object) =>
    send(teams.a.member, 'patch', `${base()}/${env}`, input);
  const archive = (env: string, person: Person = teams.a.member) =>
    send(person, 'post', `${base()}/${env}/archive`);

  /** As linhas como estão no banco, para provar que nada mudou. */
  const rows = () =>
    prisma.environment.findMany({ orderBy: [{ projectId: 'asc' }, { slug: 'asc' }] });
  const events = () => prisma.event.findMany({ orderBy: [{ type: 'asc' }, { id: 'asc' }] });

  function addEnvironment(
    name: string,
    slug: string,
    extra: { projectId?: string; archivedAt?: Date } = {},
  ) {
    return prisma.environment.create({
      data: { projectId: teams.a.project.id, name, slug, type: 'internal', ...extra },
    });
  }

  const addProject = (slug: string) =>
    prisma.project.create({ data: { teamId: teams.a.team.id, name: slug, slug } });

  it('guarda o nome como digitado e lista por nome', async () => {
    const created = await create('  Homologação UI ', {
      type: 'external',
      pipelineEnvironment: ' homolog-ui ',
      slug: 'escolhido',
      projectId: teams.b.project.id,
      usage: 'in_use',
      version: 9,
      archivedAt: NOW.toISOString(),
    });

    expect(created.status).toBe(201);
    // O schema descarta campos a mais: a comparação pega os que sobrarem.
    expect(created.body).toEqual(environmentSchema.parse(created.body));
    expect(created.body).toMatchObject({
      name: 'Homologação UI',
      slug: 'homologacao-ui',
      type: 'external',
      pipelineEnvironment: 'homolog-ui',
    });
    // Só o cadastro vem do corpo; o resto são os padrões do banco.
    await expect(rows()).resolves.toMatchObject([
      {
        projectId: teams.a.project.id,
        usage: 'free',
        usageOrigin: 'manual',
        version: 0,
        archivedAt: null,
      },
    ]);
    // As branches por serviço nascem quando alguém as informar.
    await expect(prisma.environmentService.count()).resolves.toBe(0);

    for (const name of ['vega', 'Átrio', 'LYRA']) await create(name);
    await addEnvironment('Antigo', 'antigo', { archivedAt: NOW });
    await addEnvironment('Alheio', 'alheio', { projectId: teams.b.project.id });

    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body).toEqual(environmentListSchema.parse(response.body));
    expect(response.body.map((environment: { name: string }) => environment.name)).toEqual([
      'Átrio',
      'Homologação UI',
      'LYRA',
      'vega',
    ]);
  });

  it('corpo inválido responde 400 no campo e não grava', async () => {
    const response = await create('At\u0000las', { type: 'producao' });

    expect(response.status).toBe(400);
    expect(Object.keys(apiErrorSchema.parse(response.body).fields ?? {}).sort()).toEqual([
      'name',
      'type',
    ]);
    await expect(rows()).resolves.toEqual([]);
    await expect(events()).resolves.toEqual([]);
  });

  describe('nome repetido sem diferenciar maiúsculas responde 409 no campo name', () => {
    it.each([
      ['Atlas', 'ATLAS'],
      ['Homologação', 'HOMOLOGAÇÃO'],
      ['Homologação', 'homologação'],
    ])('ao criar: "%s" e "%s"', async (existing, repeated) => {
      await create(existing);
      const before = await rows();

      const response = await create(repeated);

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(NAME_TAKEN);
      await expect(rows()).resolves.toEqual(before);
      await expect(prisma.event.count()).resolves.toBe(1);
    });

    it('ao editar, e mudar só a caixa do próprio nome funciona', async () => {
      await addEnvironment('Atlas', 'atlas');
      await addEnvironment('Vega', 'vega');
      const before = await rows();

      const repeated = await update('vega', body('atlas'));

      expect(repeated.status).toBe(409);
      expect(apiErrorSchema.parse(repeated.body)).toEqual(NAME_TAKEN);
      await expect(rows()).resolves.toEqual(before);
      expect((await update('vega', body('VEGA'))).status).toBe(200);
    });

    it('"%" e "_" não são curingas', async () => {
      await addEnvironment('hml-2', 'hml-2');

      for (const name of ['hml_2', 'hml%', '%']) expect((await create(name)).status).toBe(201);
    });

    it('o mesmo nome pode existir em outro projeto', async () => {
      await addEnvironment('Atlas', 'atlas', { projectId: teams.b.project.id });
      const lyra = await addProject('lyra');
      await addEnvironment('Atlas', 'atlas', { projectId: lyra.id });

      expect((await create('Atlas')).body).toMatchObject({ name: 'Atlas', slug: 'atlas' });
    });
  });

  it('nome arquivado pode ser reutilizado, com o mesmo slug', async () => {
    await create('Atlas');
    expect((await archive('atlas')).status).toBe(200);

    const again = await create('atlas');

    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ name: 'atlas', slug: 'atlas' });
    await expect(prisma.environment.count()).resolves.toBe(2);
    // O endereço leva ao ativo.
    expect((await update('atlas', body('Atlas 2'))).body).toMatchObject({ id: again.body.id });
  });

  it('slug ganha -2 se colidir', async () => {
    await create('Ação');

    expect((await create('Acao')).body).toMatchObject({ slug: 'acao-2' });
    expect((await create('ação!')).body).toMatchObject({ slug: 'acao-3' });
    expect((await create('🚀')).body).toMatchObject({ slug: 'ambiente' });
  });

  it('renomear não muda o slug, e editar não gera evento nem muda a versão', async () => {
    const atlas = await addEnvironment('Atlas', 'atlas');

    const response = await update('atlas', {
      name: ' Vega ',
      type: 'base',
      pipelineEnvironment: 'vega',
      slug: 'vega',
      version: 0,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: atlas.id,
      slug: 'atlas',
      name: 'Vega',
      type: 'base',
      pipelineEnvironment: 'vega',
      settingsVersion: 1,
    });
    // O cadastro tem a sua contagem: a `version` da edição dos dados continua como estava.
    await expect(rows()).resolves.toEqual([
      {
        ...atlas,
        name: 'Vega',
        type: 'base',
        pipelineEnvironment: 'vega',
        settingsVersion: 1,
      },
    ]);
    await expect(events()).resolves.toEqual([]);
  });

  describe('versão', () => {
    const VERSION_CONFLICT = {
      code: 'VERSION_CONFLICT',
      message: 'Outra pessoa alterou este ambiente.',
    };

    it('a versão do cadastro sobe a cada edição e a criação começa em zero', async () => {
      const created = await create('Atlas');
      expect(created.body.settingsVersion).toBe(0);

      const first = await update('atlas', body('Atlas', { type: 'base' }));
      const second = await update('atlas', body('Atlas', { type: 'external', version: 1 }));

      expect([first.body.settingsVersion, second.body.settingsVersion]).toEqual([1, 2]);
    });

    it('versão velha responde 409, não grava e o que a outra pessoa salvou fica', async () => {
      await addEnvironment('Atlas', 'atlas');
      // Duas pessoas abriram o ambiente na versão 0; a primeira salvou.
      await update('atlas', body('Atlas', { type: 'base' }));
      const before = await rows();

      const response = await update('atlas', body('Outro nome', { type: 'external' }));

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(VERSION_CONFLICT);
      await expect(rows()).resolves.toEqual(before);
    });

    it('versão velha é recusada mesmo sem mudar nada, antes de conferir o nome', async () => {
      await addEnvironment('Atlas', 'atlas');
      await addEnvironment('Vega', 'vega');
      await update('atlas', body('Atlas', { type: 'base' }));

      const response = await update('atlas', body('Vega'));

      expect(apiErrorSchema.parse(response.body)).toEqual(VERSION_CONFLICT);
    });

    it('editar os dados do ambiente não impede o cadastro, e o contrário também', async () => {
      const atlas = await addEnvironment('Atlas', 'atlas');
      await prisma.environment.update({ where: { id: atlas.id }, data: { version: 3 } });

      // O formulário do cadastro tem a versão do cadastro, não a dos dados.
      expect((await update('atlas', body('Atlas'))).status).toBe(200);
      await expect(
        prisma.environment.findUniqueOrThrow({ where: { id: atlas.id } }),
      ).resolves.toMatchObject({ version: 3, settingsVersion: 1 });
    });

    it('duas edições ao mesmo tempo: uma passa e a outra recebe 409', async () => {
      await addEnvironment('Atlas', 'atlas');

      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => update('atlas', body('Atlas', { type: 'base' })),
        () => update('atlas', body('Atlas', { type: 'external' })),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    });

    it.each([
      ['faltando', undefined],
      ['negativa', -1],
      ['quebrada', 1.5],
      ['texto', '0'],
    ])('versão %s responde 400 no campo version e não grava', async (_label, version) => {
      await addEnvironment('Atlas', 'atlas');
      const before = await rows();

      const response = await update('atlas', body('Atlas', { version }));

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'VALIDATION',
        fields: { version: expect.any(String) },
      });
      await expect(rows()).resolves.toEqual(before);
    });
  });

  describe('duas criações simultâneas não repetem nome nem slug', () => {
    it('mesmo nome: um 201 e o outro 409', async () => {
      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => create('Atlas'),
        () => create('atlas'),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      await expect(prisma.environment.count()).resolves.toBe(1);
      await expect(prisma.event.count()).resolves.toBe(1);
    });

    it('nomes diferentes com o mesmo slug: os dois entram', async () => {
      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => create('Ação'),
        () => create('Acao'),
      ]);

      expect(responses.map((response) => response.status)).toEqual([201, 201]);
      expect((await rows()).map((row) => row.slug)).toEqual(['acao', 'acao-2']);
    });
  });

  describe('limite', () => {
    const fill = (count: number, projectId = teams.a.project.id) =>
      prisma.environment.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          projectId,
          name: `Ambiente ${index}`,
          slug: `ambiente-${index}`,
          type: 'internal' as const,
        })),
      });
    const active = () =>
      prisma.environment.count({ where: { projectId: teams.a.project.id, archivedAt: null } });

    it('o 51º ambiente responde 400 e não grava', async () => {
      await fill(ENVIRONMENT_LIMIT - 1);

      expect((await create('Atlas')).status).toBe(201);
      const before = await rows();
      const response = await create('Vega');

      expect(response.status).toBe(400);
      expect(response.body).toEqual(LIMIT_REACHED);
      await expect(rows()).resolves.toEqual(before);
      await expect(active()).resolves.toBe(ENVIRONMENT_LIMIT);
      await expect(prisma.event.count()).resolves.toBe(1);
    });

    // O limite vem antes do nome: trocar o nome não resolveria.
    it('no limite, um nome repetido recebe a recusa do limite', async () => {
      await fill(ENVIRONMENT_LIMIT);

      const response = await create('Ambiente 0');

      expect(response.status).toBe(400);
      expect(response.body).toEqual(LIMIT_REACHED);
    });

    it('ambientes arquivados não contam', async () => {
      await fill(ENVIRONMENT_LIMIT);
      expect((await archive('ambiente-0')).status).toBe(200);

      expect((await create('Atlas')).status).toBe(201);

      await expect(active()).resolves.toBe(ENVIRONMENT_LIMIT);
      await expect(prisma.environment.count()).resolves.toBe(ENVIRONMENT_LIMIT + 1);
    });

    it('o limite é por projeto', async () => {
      const lyra = await addProject('lyra');
      await fill(ENVIRONMENT_LIMIT, lyra.id);
      await fill(ENVIRONMENT_LIMIT, teams.b.project.id);

      expect((await create('Atlas')).status).toBe(201);
    });

    it('no limite, editar e arquivar continuam funcionando', async () => {
      await fill(ENVIRONMENT_LIMIT);

      expect((await update('ambiente-0', body('Vega'))).status).toBe(200);
      expect((await archive('ambiente-1')).status).toBe(200);
    });

    it('com duas criações simultâneas no 50º lugar, só uma entra', async () => {
      await fill(ENVIRONMENT_LIMIT - 1);

      const responses = await raceUnderProjectLock(teams.a.project.id, [
        () => create('Atlas'),
        () => create('Vega'),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 400]);
      await expect(active()).resolves.toBe(ENVIRONMENT_LIMIT);
      await expect(prisma.event.count()).resolves.toBe(1);
    });
  });

  it('criar e arquivar geram um evento cada', async () => {
    const { a } = teams;
    const created = await create('Atlas');

    const response = await archive('atlas', a.admin);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(created.body);
    await expect(rows()).resolves.toMatchObject([{ archivedAt: NOW }]);
    expect((await list()).body).toEqual([]);
    const common = {
      projectId: a.project.id,
      environmentId: created.body.id,
      data: {},
      origin: 'manual',
      occurredAt: NOW,
      dedupeKey: null,
    };
    // Na ordem do enum: criado, arquivado.
    await expect(events()).resolves.toMatchObject([
      { ...common, type: 'environment_created', actorId: a.member.id },
      { ...common, type: 'environment_archived', actorId: a.admin.id },
    ]);
    await expect(prisma.event.count()).resolves.toBe(2);
  });

  it('arquivamentos simultâneos: um 200, o outro 404 e um só evento', async () => {
    await addEnvironment('Atlas', 'atlas');

    const responses = await raceUnderProjectLock(teams.a.project.id, [
      () => archive('atlas'),
      () => archive('atlas'),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 404]);
    await expect(prisma.event.count()).resolves.toBe(1);
  });

  describe('falha ao gravar o evento desfaz a ação', () => {
    const failRecord = () =>
      jest.spyOn(app.get(EventsService), 'record').mockRejectedValueOnce(new Error('falha'));

    it('ao criar', async () => {
      failRecord();

      expect((await create('Atlas')).status).toBe(500);

      await expect(rows()).resolves.toEqual([]);
    });

    it('ao arquivar', async () => {
      await addEnvironment('Atlas', 'atlas');
      const before = await rows();
      failRecord();

      expect((await archive('atlas')).status).toBe(500);

      await expect(rows()).resolves.toEqual(before);
    });
  });

  // As histórias de reserva e bloqueio escrevem a regra; aqui só o ponto onde ela entra.
  it('recusa de assertCanArchive responde 409 e não arquiva nem grava evento', async () => {
    const atlas = await addEnvironment('Atlas', 'atlas');
    const before = await rows();
    const refusal = 'Libere a reserva antes de arquivar.';
    const check = jest
      .spyOn(app.get(EnvironmentsService), 'assertCanArchive')
      .mockRejectedValueOnce(new AppError('CONFLICT', refusal));

    const response = await archive('atlas');

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(response.body)).toEqual({ code: 'CONFLICT', message: refusal });
    // Recebe a transação em andamento e o ambiente que seria arquivado.
    expect(check).toHaveBeenCalledWith(expect.anything(), atlas.id);
    await expect(rows()).resolves.toEqual(before);
    await expect(events()).resolves.toEqual([]);
  });

  it('ambiente arquivado ou inexistente responde 404', async () => {
    await addEnvironment('Antigo', 'antigo', { archivedAt: NOW });
    const before = await rows();

    for (const env of ['antigo', 'nao-existe', 'Maiuscula', 'a', '%00', 'a'.repeat(200)]) {
      for (const response of [await update(env, body('Novo')), await archive(env)]) {
        expect([env, response.status]).toEqual([env, 404]);
        expect(apiErrorSchema.parse(response.body)).toEqual(ENVIRONMENT_NOT_FOUND);
      }
    }
    await expect(rows()).resolves.toEqual(before);
    await expect(events()).resolves.toEqual([]);
  });

  it('endereço malformado é recusado antes do banco', async () => {
    const find = jest.spyOn(prisma.project, 'findFirst');

    expect((await archive('%00')).status).toBe(404);

    expect(find).not.toHaveBeenCalled();
  });

  const routes = (slug: string, env: string) =>
    [
      ['get', base(slug), undefined],
      ['post', base(slug), body('Invasor')],
      ['patch', `${base(slug)}/${env}`, body('Invasor')],
      ['post', `${base(slug)}/${env}/archive`, undefined],
    ] as [Method, string, object | undefined][];

  describe('isolamento', () => {
    it.each(['a', 'b'] as const)(
      'a equipe %s recebe 404 em todas as rotas do projeto da outra',
      async (own) => {
        const me = teams[own];
        const other = teams[own === 'a' ? 'b' : 'a'];
        await addEnvironment('Atlas', 'atlas', { projectId: other.project.id });
        const before = await rows();

        for (const slug of [other.project.slug, 'nao-existe']) {
          for (const [method, path, input] of routes(slug, 'atlas')) {
            const response = await send(me.admin, method, path, input);

            expect([method, path, response.status]).toEqual([method, path, 404]);
            expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
          }
        }
        await expect(rows()).resolves.toEqual(before);
        await expect(events()).resolves.toEqual([]);
      },
    );

    it('o ambiente de outro projeto ou equipe não é encontrado pelo meu', async () => {
      await addEnvironment('Atlas', 'atlas', { projectId: teams.b.project.id });
      const lyra = await addProject('lyra');
      await addEnvironment('Vega', 'vega', { projectId: lyra.id });
      const before = await rows();

      for (const env of ['atlas', 'vega']) {
        for (const response of [await update(env, body('Invasor')), await archive(env)]) {
          expect(response.status).toBe(404);
          expect(apiErrorSchema.parse(response.body)).toEqual(ENVIRONMENT_NOT_FOUND);
        }
      }
      await expect(rows()).resolves.toEqual(before);
      await expect(events()).resolves.toEqual([]);
    });

    it('com o mesmo slug nas duas equipes, só o da própria muda', async () => {
      // O da outra equipe é gravado antes: uma busca sem o filtro o encontraria primeiro.
      const theirs = await addEnvironment('Atlas', 'atlas', { projectId: teams.b.project.id });
      const mine = await addEnvironment('Atlas', 'atlas');

      expect((await update('atlas', body('Vega'))).body).toMatchObject({ id: mine.id });
      expect((await archive('atlas')).body).toMatchObject({ id: mine.id });

      await expect(
        prisma.environment.findUniqueOrThrow({ where: { id: theirs.id } }),
      ).resolves.toEqual(theirs);
    });

    it('projeto arquivado responde 404 em todas as rotas', async () => {
      await addEnvironment('Atlas', 'atlas');
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { archivedAt: NOW },
      });
      const before = await rows();

      for (const [method, path, input] of routes(teams.a.project.slug, 'atlas')) {
        const response = await send(teams.a.member, method, path, input);

        expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });

  describe('acesso', () => {
    it('sem token responde 401 e quem não é membro, 403', async () => {
      await addEnvironment('Atlas', 'atlas');
      const before = await rows();
      const outsider = { ...teams.a.member, supabaseId: randomUUID() };

      for (const [method, path, input] of routes(teams.a.project.slug, 'atlas')) {
        const anonymous = await request(app.getHttpServer())[method](path).send(input);
        const stranger = await send(outsider, method, path, input);

        expect([anonymous.status, stranger.status]).toEqual([401, 403]);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });
});
