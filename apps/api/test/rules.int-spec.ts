import { randomUUID } from 'node:crypto';
import { apiErrorSchema, rulesResponseSchema, rulesStatusesSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { ProjectsService } from '../src/projects/projects.service';
import { ProviderRegistry } from '../src/adapters/registry';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { createApp } from './create-app';
import { apiClient, type Method } from './support/api-client';
import { createTestAuth } from './support/auth';
import { fakeProviders, fakeStatuses } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

const PROJECT_NOT_FOUND = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };
const DEFAULTS = {
  ticketRegex: String.raw`[A-Z]+-\d+`,
  defaultDuration: 'D1',
  validateConsistency: true,
  releaseOnStatus: false,
  releaseStatuses: [],
  releaseOnMerge: false,
  trackerProjectKey: '',
  autoMarkInUse: true,
  autoFillTicket: true,
  autoFollowAssignee: true,
};
const CHANGED = {
  ticketRegex: String.raw`(?:ATL|VEGA)-\d{1,6}`,
  defaultDuration: 'UNTIL_RELEASED',
  validateConsistency: false,
  releaseOnStatus: false,
  releaseStatuses: [],
  releaseOnMerge: false,
  trackerProjectKey: '',
  autoMarkInUse: true,
  autoFillTicket: true,
  autoFollowAssignee: true,
};

// A resposta traz também a versão (zero num projeto novo, mais um a cada gravação) e o padrão
// sugerido pela conexão de tarefas (nulo sem conexão).
const shown = (rules: object, suggestedTicketRegex: string | null = null, version = 0) => ({
  ...rules,
  version,
  suggestedTicketRegex,
});

const VERSION_CONFLICT = { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou as regras.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('regras do projeto', () => {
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
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fakeStatuses.reset();
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (slug = teams.a.project.slug) => `/projects/${slug}/rules`;
  const read = (person: Person = teams.a.member, slug?: string) => send(person, 'get', path(slug));
  // Sem dizer outra, o corpo leva a versão inicial, a de um projeto que ninguém gravou ainda.
  const save = (body: object, person: Person = teams.a.admin, slug?: string) =>
    send(person, 'put', path(slug), { version: 0, ...body });

  /** As linhas como estão no banco, para provar que nada mudou. */
  const rows = () => prisma.project.findMany({ orderBy: [{ teamId: 'asc' }, { slug: 'asc' }] });

  it('devolve os padrões de um projeto novo', async () => {
    const response = await read();

    expect(response.status).toBe(200);
    // Só as três regras: o resto do projeto não vai junto.
    expect(response.body).toEqual(shown(DEFAULTS));
    expect(rulesResponseSchema.parse(response.body)).toEqual(shown(DEFAULTS));
  });

  it('sugere o padrão da plataforma de tarefas da conexão escolhida, e só dela', async () => {
    const { a, b } = teams;
    const connection = (teamId: string, kind: 'code' | 'tracker', provider: string) =>
      prisma.connection.create({
        data: { teamId, kind, provider, name: `${provider}-${teamId}`, credentialCipher: 'x' },
      });
    const code = await connection(a.team.id, 'code', 'falsa_codigo');
    const tracker = await connection(a.team.id, 'tracker', 'falsa_tarefas');

    // Só conexão de código: nada a sugerir.
    await prisma.project.update({
      where: { id: a.project.id },
      data: { codeConnectionId: code.id },
    });
    expect((await read()).body.suggestedTicketRegex).toBeNull();

    await prisma.project.update({
      where: { id: a.project.id },
      data: { trackerConnectionId: tracker.id },
    });
    expect((await read()).body.suggestedTicketRegex).toBe(String.raw`TAREFA-\d+`);
    expect((await save(CHANGED)).body.suggestedTicketRegex).toBe(String.raw`TAREFA-\d+`);
    // O padrão guardado não muda sozinho.
    expect((await read()).body.ticketRegex).toBe(CHANGED.ticketRegex);
    // Outra equipe nunca vê a sugestão.
    expect((await read(b.member, b.project.slug)).body.suggestedTicketRegex).toBeNull();
  });

  it('grava e devolve as regras', async () => {
    const { a, b } = teams;

    const response = await save({
      ...CHANGED,
      ticketRegex: `  ${CHANGED.ticketRegex} `,
      name: 'Invasão',
      slug: 'outro',
      teamId: b.team.id,
      archivedAt: new Date().toISOString(),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(shown(CHANGED, null, 1));
    expect((await read()).body).toEqual(shown(CHANGED, null, 1));
    // Nada além das três regras e da versão muda.
    await expect(
      prisma.project.findUniqueOrThrow({ where: { id: a.project.id } }),
    ).resolves.toEqual({ ...a.project, ...CHANGED, trackerProjectKey: null, rulesVersion: 1 });
    await expect(
      prisma.project.findUniqueOrThrow({ where: { id: b.project.id } }),
    ).resolves.toEqual(b.project);
  });

  it.each([
    ['inválida', '(', 'Este padrão é inválido ou não é suportado.'],
    ['não suportada', String.raw`(a)\1`, 'Este padrão é inválido ou não é suportado.'],
    ['com caractere nulo', 'AC\u0000', 'Este padrão é inválido ou não é suportado.'],
    ['longa', 'a'.repeat(101), 'O padrão pode ter no máximo 100 caracteres.'],
    ['complexa', 'a{1000}b{1000}', 'Este padrão é complexo demais. Simplifique.'],
    ['vazia', '   ', 'Informe o padrão do ticket.'],
  ])(
    'regex %s responde 400 no campo ticketRegex e não grava',
    async (_label, ticketRegex, message) => {
      const before = await rows();

      const response = await save({ ...CHANGED, ticketRegex });

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'VALIDATION',
        fields: { ticketRegex: message },
      });
      await expect(rows()).resolves.toEqual(before);
    },
  );

  describe('versão', () => {
    it('quem enviou a versão que viu grava, e a versão sobe', async () => {
      expect((await save(CHANGED)).body.version).toBe(1);
      const second = await save({ ...CHANGED, validateConsistency: true, version: 1 });

      expect(second.status).toBe(200);
      expect(second.body.version).toBe(2);
    });

    it('versão velha responde 409, não grava e o que a outra pessoa salvou fica', async () => {
      // Duas pessoas abriram a tela na versão 0; a primeira salvou.
      await save(CHANGED);
      const before = await rows();

      const response = await save({ ...DEFAULTS, defaultDuration: 'D3', version: 0 });

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(VERSION_CONFLICT);
      await expect(rows()).resolves.toEqual(before);
    });

    it('versão velha é recusada mesmo sem mudar nada', async () => {
      await save(CHANGED);

      const response = await save({ ...CHANGED, version: 0 });

      expect(response.status).toBe(409);
    });

    it('duas gravações ao mesmo tempo: uma passa e a outra recebe 409', async () => {
      const results = await Promise.all([
        save(CHANGED),
        save({ ...CHANGED, defaultDuration: 'D3' }),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      await expect(
        prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } }),
      ).resolves.toMatchObject({ rulesVersion: 1 });
    });

    it.each([
      ['faltando', undefined],
      ['negativa', -1],
      ['quebrada', 1.5],
      ['texto', '0'],
    ])('versão %s responde 400 no campo version e não grava', async (_label, version) => {
      const before = await rows();

      const response = await send(teams.a.admin, 'put', path(), { ...CHANGED, version });

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'VALIDATION',
        fields: { version: expect.any(String) },
      });
      await expect(rows()).resolves.toEqual(before);
    });
  });

  // O `PUT` substitui as três regras: faltar uma é erro, e não "manter como está".
  it('corpo incompleto responde 400 nos campos que faltam', async () => {
    const before = await rows();

    const response = await send(teams.a.admin, 'put', path(), { version: 0 });

    expect(response.status).toBe(400);
    expect(Object.keys(apiErrorSchema.parse(response.body).fields ?? {}).sort()).toEqual([
      'autoFillTicket',
      'autoFollowAssignee',
      'autoMarkInUse',
      'defaultDuration',
      'releaseOnMerge',
      'releaseOnStatus',
      'releaseStatuses',
      'ticketRegex',
      'trackerProjectKey',
      'validateConsistency',
    ]);
    await expect(rows()).resolves.toEqual(before);
  });

  it('projeto arquivado no meio do caminho: 404 e nada é gravado', async () => {
    const service = app.get(ProjectsService);
    const findOwned = service.findOwned.bind(service);
    jest.spyOn(service, 'findOwned').mockImplementationOnce(async (teamId, slug) => {
      const found = await findOwned(teamId, slug);
      await prisma.project.update({ where: { id: found.id }, data: { archivedAt: new Date() } });
      return found;
    });

    const response = await save(CHANGED);

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
    await expect(
      prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } }),
    ).resolves.toMatchObject({ ...DEFAULTS, trackerProjectKey: null });
  });

  describe('isolamento', () => {
    it.each(['a', 'b'] as const)(
      'a equipe %s não lê nem grava as regras do projeto da outra',
      async (own) => {
        const me = teams[own];
        const other = teams[own === 'a' ? 'b' : 'a'];
        const before = await rows();

        for (const slug of [other.project.slug, 'nao-existe', 'Maiuscula', '%00']) {
          for (const response of [
            await read(me.admin, slug),
            await save(CHANGED, me.admin, slug),
          ]) {
            expect([slug, response.status]).toEqual([slug, 404]);
            expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
          }
        }
        await expect(rows()).resolves.toEqual(before);
      },
    );

    it('com o mesmo slug nas duas equipes, cada uma vê e grava o seu', async () => {
      const { a, b } = teams;
      const add = (teamId: string) =>
        prisma.project.create({ data: { teamId, name: 'Atlas', slug: 'atlas' } });
      // O da outra equipe é gravado antes: uma busca sem o filtro o encontraria primeiro.
      const theirs = await add(b.team.id);
      await add(a.team.id);

      expect((await save(CHANGED, a.admin, 'atlas')).body).toEqual(shown(CHANGED, null, 1));

      expect((await read(a.member, 'atlas')).body).toEqual(shown(CHANGED, null, 1));
      expect((await read(b.member, 'atlas')).body).toEqual(shown(DEFAULTS));
      await expect(prisma.project.findUniqueOrThrow({ where: { id: theirs.id } })).resolves.toEqual(
        theirs,
      );
    });

    it('projeto arquivado responde 404', async () => {
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { archivedAt: new Date() },
      });
      const before = await rows();

      for (const response of [await read(), await save(CHANGED)]) {
        expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });

  describe('automações', () => {
    it.each(['autoMarkInUse', 'autoFillTicket', 'autoFollowAssignee'] as const)(
      '%s desliga sozinha, sobe a versão e não mexe em outro projeto',
      async (option) => {
        const before = await prisma.project.findUniqueOrThrow({ where: { id: teams.b.project.id } });
        const response = await save({ ...DEFAULTS, [option]: false });

        expect(response.status).toBe(200);
        expect(response.body).toEqual(shown({ ...DEFAULTS, [option]: false }, null, 1));
        expect((await read()).body).toEqual(shown({ ...DEFAULTS, [option]: false }, null, 1));
        await expect(
          prisma.project.findUniqueOrThrow({ where: { id: teams.b.project.id } }),
        ).resolves.toEqual(before);
      },
    );
  });

  describe('liberação automática', () => {
    const RELEASE = {
      releaseOnStatus: true,
      releaseStatuses: ['Concluído', 'Concluído', 'Closed'],
      releaseOnMerge: true,
      trackerProjectKey: 'ACME',
    };

    it('vem desligada, grava os status sem repetir e guarda a chave do projeto', async () => {
      const response = await save({ ...CHANGED, ...RELEASE });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        releaseOnStatus: true,
        releaseStatuses: ['Concluído', 'Closed'],
        releaseOnMerge: true,
        trackerProjectKey: 'ACME',
      });
      await expect(
        prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } }),
      ).resolves.toMatchObject({ releaseOnStatus: true, trackerProjectKey: 'ACME' });
      // Sem chave, volta a nula no banco e vazia na tela.
      const cleared = await save({ ...CHANGED, trackerProjectKey: '', version: 1 });
      expect(cleared.body.trackerProjectKey).toBe('');
      await expect(
        prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } }),
      ).resolves.toMatchObject({ trackerProjectKey: null });
    });

    it('recusa ligar a liberação pelo ticket sem status ou sem chave do projeto', async () => {
      const noStatuses = await save({ ...CHANGED, ...RELEASE, releaseStatuses: [] });
      const noKey = await save({ ...CHANGED, ...RELEASE, trackerProjectKey: '' });

      expect(noStatuses.status).toBe(400);
      expect(noStatuses.body.fields).toHaveProperty('releaseStatuses');
      expect(noKey.status).toBe(400);
      expect(noKey.body.fields).toHaveProperty('trackerProjectKey');
    });

    describe('lista de status', () => {
      // A conexão nasce pela API (o token fica cifrado de verdade).
      const connect = () => connectTracker(send, teams.a.admin, teams.a.project.slug);
      const statuses = () => send(teams.a.admin, 'get', `${path()}/statuses`);

      it('sem conexão de tarefas ou sem chave, diz o motivo e não consulta a plataforma', async () => {
        expect((await statuses()).body).toEqual({
          state: 'no_tracker',
          statuses: [],
          notFound: [],
        });
        await connect();
        expect((await statuses()).body).toEqual({ state: 'no_key', statuses: [], notFound: [] });
        expect(fakeStatuses.calls).toEqual([]);
      });

      it('traz os nomes exatos e aponta os escolhidos que a plataforma não tem mais', async () => {
        await connect();
        await prisma.project.update({
          where: { id: teams.a.project.id },
          data: { trackerProjectKey: 'ACME', releaseStatuses: ['Concluído', 'Antigo'] },
        });
        fakeStatuses.byProject.ACME = ['A fazer', 'Concluído'];

        const response = await statuses();

        expect(rulesStatusesSchema.parse(response.body)).toEqual({
          state: 'ok',
          statuses: ['A fazer', 'Concluído'],
          notFound: ['Antigo'],
        });
        expect(fakeStatuses.calls).toEqual(['ACME']);
      });

      it('plataforma fora do ar vira "indisponível", sem derrubar a tela', async () => {
        await connect();
        await prisma.project.update({
          where: { id: teams.a.project.id },
          data: { trackerProjectKey: 'ACME' },
        });
        fakeStatuses.down = true;

        const response = await statuses();

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ state: 'unavailable', statuses: [], notFound: [] });
      });

      it('outra equipe não enxerga o projeto', async () => {
        const response = await send(teams.b.admin, 'get', `${path()}/statuses`);
        expect(apiErrorSchema.parse(response.body)).toEqual(PROJECT_NOT_FOUND);
      });
    });
  });

  describe('acesso', () => {
    it('membro comum lê as regras, mas não grava nem lista os status (403)', async () => {
      const before = await rows();

      expect((await read()).status).toBe(200);
      const put = await save(CHANGED, teams.a.member);
      const statuses = await send(teams.a.member, 'get', `${path()}/statuses`);

      expect([put.status, statuses.status]).toEqual([403, 403]);
      await expect(rows()).resolves.toEqual(before);
    });

    it('sem token responde 401 e quem não é membro, 403', async () => {
      const before = await rows();
      const outsider = { ...teams.a.member, supabaseId: randomUUID() };

      for (const method of ['get', 'put'] satisfies Method[]) {
        const anonymous = await request(app.getHttpServer())[method](path()).send(CHANGED);
        const stranger = await send(outsider, method, path(), CHANGED);

        expect([anonymous.status, stranger.status]).toEqual([401, 403]);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });
});
