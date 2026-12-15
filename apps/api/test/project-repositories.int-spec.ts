import { apiErrorSchema, repositoryListSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeCalls, fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('repositórios da conexão de código do projeto', () => {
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
    fakeCalls.listRepositories = 0;
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (slug = teams.a.project.slug) => `/projects/${slug}/repositories`;

  // A conexão nasce pela API, como na vida real: o token fica cifrado e só o servidor o abre.
  async function connect(token: string, provider = 'falsa_codigo', name = 'Código da Acme') {
    const created = await send(teams.a.admin, 'post', '/connections', {
      kind: 'code',
      provider,
      name,
      baseUrl: null,
      token,
    });
    expect(created.status).toBe(201);
    const chosen = await send(
      teams.a.admin,
      'put',
      `/projects/${teams.a.project.slug}/connections`,
      {
        codeConnectionId: created.body.id,
        trackerConnectionId: null,
      },
    );
    expect(chosen.status).toBe(200);
    return created.body.id as string;
  }

  it('qualquer membro lista o que a plataforma devolve, no formato do contrato', async () => {
    await connect('valido');
    const res = await send(teams.a.member, 'get', path());
    expect(res.status).toBe(200);
    expect(repositoryListSchema.parse(res.body)).toEqual(res.body);
    expect(res.body.repositories.map((r: { externalId: string }) => r.externalId)).toEqual([
      'acme/atlas-ui',
      'acme/atlas-server',
    ]);
    expect(res.body.complete).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/valido|cipher/i);
  });

  it('lista incompleta e lista vazia chegam como são', async () => {
    await connect('incompleto');
    expect((await send(teams.a.member, 'get', path())).body).toMatchObject({ complete: false });
    await connect('vazio', 'falsa_codigo', 'Outra');
    expect((await send(teams.a.member, 'get', path())).body).toEqual({
      repositories: [],
      complete: true,
    });
  });

  it('guarda a lista por um minuto: a segunda chamada não vai à plataforma', async () => {
    await connect('valido');
    await send(teams.a.member, 'get', path());
    await send(teams.a.admin, 'get', path());
    expect(fakeCalls.listRepositories).toBe(1);
  });

  it('trocar o token invalida a lista guardada', async () => {
    const id = await connect('valido');
    await send(teams.a.member, 'get', path());
    const edited = await send(teams.a.admin, 'patch', `/connections/${id}`, {
      name: 'Código da Acme',
      baseUrl: null,
      token: 'vazio',
    });
    expect(edited.status).toBe(200);
    const res = await send(teams.a.member, 'get', path());
    expect(res.body).toEqual({ repositories: [], complete: true });
    expect(fakeCalls.listRepositories).toBe(2);
  });

  it.each([
    ['invalido', 'recusou o token'],
    ['sem-acesso', 'não tem acesso'],
    ['limite', 'limite de requisições'],
    ['fora-do-ar', 'Não foi possível falar com a plataforma'],
  ])(
    'plataforma que responde "%s" vira conflito em português, sem citar o token',
    async (token, text) => {
      await connect(token);
      const res = await send(teams.a.member, 'get', path());
      expect(res.status).toBe(409);
      expect(apiErrorSchema.parse(res.body).code).toBe('CONFLICT');
      expect(res.body.message).toContain(text);
      expect(JSON.stringify(res.body)).not.toContain(token === 'fora-do-ar' ? 'fora do ar' : '\0');
      // Falha não fica guardada: a próxima chamada tenta de novo.
      await send(teams.a.member, 'get', path());
      expect(fakeCalls.listRepositories).toBe(2);
    },
  );

  it('projeto sem conexão de código: conflito explicado', async () => {
    const res = await send(teams.a.member, 'get', path());
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Este projeto ainda não tem uma conexão de código.');
    expect(fakeCalls.listRepositories).toBe(0);
  });

  it('plataforma sem adaptador: conflito explicado', async () => {
    await connect('valido', 'falsa_sem_adaptador', 'Sem adaptador');
    const res = await send(teams.a.member, 'get', path());
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('ainda não está disponível');
  });

  it('projeto de outra equipe ou inexistente: não encontrado', async () => {
    await connect('valido');
    expect((await send(teams.b.member, 'get', path())).status).toBe(404);
    expect((await send(teams.a.member, 'get', path('nao-existe'))).status).toBe(404);
    expect(fakeCalls.listRepositories).toBe(0);
  });

  it('conexão de código de outra equipe ligada ao projeto por engano: 404 e a plataforma nem é chamada', async () => {
    // A conexão da Vega é válida (token real, cifrado pela API): se a busca esquecesse a equipe,
    // a plataforma seria chamada e os repositórios voltariam. O banco aceita o vínculo (a chave
    // estrangeira só olha o id da conexão); a defesa é abrir a conexão com a equipe do projeto.
    const created = await send(teams.b.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código da Vega',
      baseUrl: null,
      token: 'valido',
    });
    expect(created.status).toBe(201);
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { codeConnectionId: created.body.id },
    });

    const res = await send(teams.a.member, 'get', path());
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/acme\/atlas/i);
    expect(fakeCalls.listRepositories).toBe(0);
  });

  it('sem login: recusado', async () => {
    const res = await request(app.getHttpServer()).get(path());
    expect(res.status).toBe(401);
  });
});
