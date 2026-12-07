import { apiErrorSchema, projectConnectionsSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const CONNECTION_NOT_FOUND = { code: 'NOT_FOUND', message: 'Conexão não encontrada.' };
const NONE = { codeConnectionId: null, trackerConnectionId: null };

describe('conexões do projeto', () => {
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
        .useValue(new ProviderRegistry(fakeProviders)),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (slug = teams.a.project.slug) => `/projects/${slug}/connections`;
  const seed = (team: Teams['a'], kind: 'code' | 'tracker', name: string) =>
    prisma.connection.create({
      data: {
        teamId: team.team.id,
        kind,
        provider: kind === 'code' ? 'falsa_codigo' : 'falsa_tarefas',
        name,
        credentialCipher: 'segredo-cifrado',
      },
    });

  it('começa sem conexões', async () => {
    const res = await send(teams.a.member, 'get', path());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ code: null, tracker: null });
  });

  it('admin escolhe e tira; a resposta traz só nome e plataforma, nunca a credencial', async () => {
    const code = await seed(teams.a, 'code', 'Código da Acme');
    const tracker = await seed(teams.a, 'tracker', 'Tarefas da Acme');

    const set = await send(teams.a.admin, 'put', path(), {
      codeConnectionId: code.id,
      trackerConnectionId: tracker.id,
    });
    expect(set.status).toBe(200);
    expect(projectConnectionsSchema.parse(set.body)).toEqual(set.body);
    expect(set.body).toEqual({
      code: {
        id: code.id,
        name: 'Código da Acme',
        provider: 'falsa_codigo',
        providerName: 'Plataforma Falsa de Código',
      },
      tracker: {
        id: tracker.id,
        name: 'Tarefas da Acme',
        provider: 'falsa_tarefas',
        providerName: 'Plataforma Falsa de Tarefas',
      },
    });
    expect(JSON.stringify(set.body)).not.toMatch(/segredo|cipher/i);

    // Membro vê o que o admin escolheu.
    expect((await send(teams.a.member, 'get', path())).body).toEqual(set.body);

    const cleared = await send(teams.a.admin, 'put', path(), NONE);
    expect(cleared.body).toEqual({ code: null, tracker: null });
    const row = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect([row.codeConnectionId, row.trackerConnectionId]).toEqual([null, null]);
  });

  it('membro não escolhe', async () => {
    const code = await seed(teams.a, 'code', 'Código da Acme');
    const res = await send(teams.a.member, 'put', path(), { ...NONE, codeConnectionId: code.id });
    expect(res.status).toBe(403);
    const row = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(row.codeConnectionId).toBeNull();
  });

  it('recusa o tipo errado, com a mensagem no campo', async () => {
    const code = await seed(teams.a, 'code', 'Código da Acme');
    const tracker = await seed(teams.a, 'tracker', 'Tarefas da Acme');

    const wrongCode = await send(teams.a.admin, 'put', path(), {
      codeConnectionId: tracker.id,
      trackerConnectionId: null,
    });
    expect(wrongCode.status).toBe(400);
    expect(apiErrorSchema.parse(wrongCode.body).fields).toEqual({
      codeConnectionId: 'Escolha uma conexão de código.',
    });

    const wrongTracker = await send(teams.a.admin, 'put', path(), {
      codeConnectionId: null,
      trackerConnectionId: code.id,
    });
    expect(wrongTracker.status).toBe(400);
    expect(apiErrorSchema.parse(wrongTracker.body).fields).toEqual({
      trackerConnectionId: 'Escolha uma conexão de tarefas.',
    });
  });

  it('conexão de outra equipe é "não encontrada", como a que não existe', async () => {
    const foreign = await seed(teams.b, 'code', 'Da Vega');
    for (const id of [foreign.id, '3f6c1d1e-7a47-4b3b-9a53-1c2d4e5f6a7b']) {
      const res = await send(teams.a.admin, 'put', path(), { ...NONE, codeConnectionId: id });
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject(CONNECTION_NOT_FOUND);
    }
    const row = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(row.codeConnectionId).toBeNull();
  });

  it('projeto de outra equipe é "não encontrado" para ler e para escolher', async () => {
    const mine = await seed(teams.a, 'code', 'Código da Acme');
    const read = await send(teams.a.member, 'get', path(teams.b.project.slug));
    expect(read.status).toBe(404);
    const write = await send(teams.a.admin, 'put', path(teams.b.project.slug), {
      ...NONE,
      codeConnectionId: mine.id,
    });
    expect(write.status).toBe(404);
  });

  it('valida o corpo: os dois campos, com identificador válido', async () => {
    expect((await send(teams.a.admin, 'put', path(), { codeConnectionId: null })).status).toBe(400);
    expect(
      (await send(teams.a.admin, 'put', path(), { ...NONE, codeConnectionId: 'x' })).status,
    ).toBe(400);
  });

  it('o mesmo projeto pode escolher conexões de plataformas diferentes e trocá-las', async () => {
    const one = await seed(teams.a, 'code', 'Primeira');
    const two = await seed(teams.a, 'code', 'Segunda');
    await send(teams.a.admin, 'put', path(), { ...NONE, codeConnectionId: one.id });
    const res = await send(teams.a.admin, 'put', path(), { ...NONE, codeConnectionId: two.id });
    expect(res.body.code.name).toBe('Segunda');
  });

  // A chave estrangeira decide a corrida: ou a escolha vence e a remoção é recusada (409), ou a
  // remoção vence e a escolha não acha a conexão (404). Nunca sobra um projeto apontando para uma
  // conexão que não existe, e nunca há erro do servidor.
  it('escolher e remover a mesma conexão ao mesmo tempo nunca deixa o projeto sem destino', async () => {
    const outcomes = new Set<string>();
    for (let round = 0; round < 10; round += 1) {
      const conn = await seed(teams.a, 'code', `Corrida ${round}`);
      const [chosen, removed] = await Promise.all([
        send(teams.a.admin, 'put', path(), { ...NONE, codeConnectionId: conn.id }),
        send(teams.a.admin, 'delete', `/connections/${conn.id}`),
      ]);
      expect([200, 404]).toContain(chosen.status);
      expect([200, 409]).toContain(removed.status);

      const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
      const still = await prisma.connection.findUnique({ where: { id: conn.id } });
      if (project.codeConnectionId === conn.id) expect(still).not.toBeNull();
      else if (removed.status === 200) expect(still).toBeNull();
      // Nunca uma escolha aceita com a conexão removida.
      expect(chosen.status === 200 && removed.status === 200).toBe(false);
      outcomes.add(`${chosen.status}/${removed.status}`);

      await send(teams.a.admin, 'put', path(), NONE);
    }
    // Só combinações coerentes: escolha ok + remoção recusada, ou o inverso.
    for (const outcome of outcomes) expect(['200/409', '404/200']).toContain(outcome);
  });
});
