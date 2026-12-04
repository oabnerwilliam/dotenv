import {
  apiErrorSchema,
  CONNECTION_LIMIT,
  connectionListSchema,
  connectionViewSchema,
  providerListSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { decryptToken, parseKeyRing } from '../src/connections/crypto';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

// Nomes públicos e internos para o resolvedor falso: nenhum teste faz DNS de verdade.
const HOSTS: Record<string, string[]> = {
  'git.acme.example': ['203.0.113.10'],
  'interno.acme.example': ['10.0.0.5'],
  'meta.acme.example': ['169.254.169.254'],
};
const resolver = async (host: string) => {
  const found = HOSTS[host];
  if (!found) throw new Error('ENOTFOUND');
  return found;
};

const TOKEN = 'valido';
const SECRET = 'segredo-que-nunca-pode-vazar';
const NOT_FOUND = { code: 'NOT_FOUND', message: 'Conexão não encontrada.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = { supabaseId: string };

describe('conexões da equipe', () => {
  const identity = createIdentityStub();
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let hostResolver: (host: string) => Promise<string[]>;
  // Toda resposta passa por aqui: nenhuma pode conter um token usado nos testes.
  const bodies: string[] = [];

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(identity)
        .overrideProvider(ProviderRegistry)
        .useValue(new ProviderRegistry(fakeProviders))
        .overrideProvider(BASE_URL_RESOLVER)
        .useValue((host: string) => hostResolver(host)),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    hostResolver = resolver;
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
    for (const body of bodies) {
      expect(body).not.toContain(SECRET);
      expect(body).not.toMatch(/cipher|credentialType/i);
    }
  });

  async function send(
    person: Person,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) {
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    const agent = request(app.getHttpServer());
    const pending = agent[method](path).set('Authorization', `Bearer ${token}`);
    const response = await (body ? pending.send(body) : pending);
    bodies.push(response.text);
    return response;
  }

  const create = (person: Person, body: object) => send(person, 'post', '/connections', body);
  const valid = (extra: object = {}) => ({
    kind: 'code',
    provider: 'falsa_codigo',
    name: 'Código da Acme',
    baseUrl: null,
    token: TOKEN,
    ...extra,
  });

  const seed = (team: Teams['a'], name: string, extra: object = {}) =>
    prisma.connection.create({
      data: {
        teamId: team.team.id,
        kind: 'code',
        provider: 'falsa_codigo',
        name,
        credentialCipher: 'x',
        ...extra,
      },
    });

  describe('GET /connection-providers e /connections', () => {
    it('qualquer membro vê as plataformas e só as conexões da própria equipe, sem credencial', async () => {
      const { a, b } = teams;
      await seed(a, 'Tarefas', { kind: 'tracker', provider: 'falsa_tarefas' });
      await seed(a, 'código');
      await seed(b, 'Da Vega');

      const providers = await send(a.member, 'get', '/connection-providers');
      expect(providers.status).toBe(200);
      expect(providerListSchema.parse(providers.body)).toHaveLength(3);

      const res = await send(a.member, 'get', '/connections');
      expect(res.status).toBe(200);
      const list = connectionListSchema.parse(res.body);
      expect(list.map((c) => c.name)).toEqual(['código', 'Tarefas']);
      expect(list[0]!.providerName).toBe('Plataforma Falsa de Código');
      expect(Object.keys(res.body[0]).sort()).toEqual(
        [
          'baseUrl',
          'id',
          'kind',
          'lastCheckedAt',
          'name',
          'provider',
          'providerName',
          'state',
        ].sort(),
      );
    });

    it('sem token a resposta é 401', async () => {
      expect((await request(app.getHttpServer()).get('/connections')).status).toBe(401);
    });
  });

  describe('POST /connections', () => {
    it('admin cria; o token fica cifrado e só abre com o id da conexão', async () => {
      const res = await create(teams.a.admin, valid({ token: SECRET }));

      expect(res.status).toBe(201);
      const view = connectionViewSchema.parse(res.body);
      expect(view).toMatchObject({ state: 'unchecked', lastCheckedAt: null, baseUrl: null });

      const row = await prisma.connection.findUniqueOrThrow({ where: { id: view.id } });
      expect(row.teamId).toBe(teams.a.team.id);
      expect(row.credentialCipher).not.toContain(SECRET);
      const ring = parseKeyRing(process.env.CONNECTION_ENCRYPTION_KEY as string, 1);
      expect(decryptToken(row.credentialCipher, ring, view.id)).toBe(SECRET);
      expect(() => decryptToken(row.credentialCipher, ring, teams.b.team.id)).toThrow();
    });

    it('membro não cria', async () => {
      const res = await create(teams.a.member, valid());
      expect(res.status).toBe(403);
      expect(await prisma.connection.count()).toBe(0);
    });

    it('aceita endereço base público e recusa os internos', async () => {
      expect(
        (await create(teams.a.admin, valid({ baseUrl: 'https://git.acme.example' }))).status,
      ).toBe(201);
      for (const baseUrl of [
        'https://interno.acme.example',
        'https://meta.acme.example',
        'https://127.0.0.1',
        'https://nao-existe.acme.example',
        'http://git.acme.example',
      ]) {
        const res = await create(teams.a.admin, valid({ name: baseUrl, baseUrl }));
        expect(res.status).toBe(400);
        expect(apiErrorSchema.parse(res.body).fields).toHaveProperty('baseUrl');
      }
      expect(await prisma.connection.count()).toBe(1);
    });

    it('plataforma desconhecida ou de outro tipo, e regras do endereço base da plataforma', async () => {
      const cases: [object, string][] = [
        [{ provider: 'nao_existe' }, 'provider'],
        [{ kind: 'tracker' }, 'provider'], // falsa_codigo não é de tarefas
        [{ provider: 'falsa_tarefas', kind: 'tracker' }, 'baseUrl'], // exige endereço
        [{ provider: 'falsa_sem_adaptador', baseUrl: 'https://git.acme.example' }, 'baseUrl'], // não aceita
      ];
      for (const [extra, field] of cases) {
        const res = await create(teams.a.admin, valid(extra));
        expect(res.status).toBe(400);
        expect(apiErrorSchema.parse(res.body).fields).toHaveProperty(field);
      }
    });

    it('entrada inválida volta com o erro no campo', async () => {
      const res = await create(teams.a.admin, valid({ name: ' ', token: 'com espaço' }));
      expect(res.status).toBe(400);
      expect(Object.keys(apiErrorSchema.parse(res.body).fields ?? {}).sort()).toEqual([
        'name',
        'token',
      ]);
    });

    it('nome repetido na equipe (sem diferenciar maiúsculas) é conflito; em outra equipe, não', async () => {
      expect((await create(teams.a.admin, valid())).status).toBe(201);
      const again = await create(teams.a.admin, valid({ name: 'CÓDIGO DA ACME' }));
      expect(again.status).toBe(409);
      expect(apiErrorSchema.parse(again.body).fields).toHaveProperty('name');
      expect((await create(teams.b.admin, valid())).status).toBe(201);
    });

    it('limite por equipe', async () => {
      await prisma.connection.createMany({
        data: Array.from({ length: CONNECTION_LIMIT }, (_, i) => ({
          teamId: teams.a.team.id,
          kind: 'code' as const,
          provider: 'falsa_codigo',
          name: `c${i}`,
          credentialCipher: 'x',
        })),
      });
      const res = await create(teams.a.admin, valid());
      expect(res.status).toBe(409);
      expect((await create(teams.b.admin, valid())).status).toBe(201);
    });

    it('criações ao mesmo tempo com o mesmo nome: só uma passa', async () => {
      const results = await Promise.all(
        Array.from({ length: 4 }, () => create(teams.a.admin, valid())),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
      expect(await prisma.connection.count()).toBe(1);
    });
  });

  describe('PATCH /connections/:id', () => {
    async function made(extra: object = {}) {
      const res = await create(teams.a.admin, valid(extra));
      return connectionViewSchema.parse(res.body);
    }
    const cipherOf = async (id: string) =>
      (await prisma.connection.findUniqueOrThrow({ where: { id } })).credentialCipher;

    it('renomeia sem mexer no token nem no estado', async () => {
      const { id } = await made();
      await prisma.connection.update({
        where: { id },
        data: { state: 'ok', lastCheckedAt: new Date() },
      });
      const before = await cipherOf(id);

      const res = await send(teams.a.admin, 'patch', `/connections/${id}`, {
        name: 'Novo nome',
        baseUrl: null,
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ name: 'Novo nome', state: 'ok' });
      expect(await cipherOf(id)).toBe(before);
    });

    it('trocar o token recifra e volta o estado para "ainda não testada"', async () => {
      const { id } = await made();
      await prisma.connection.update({
        where: { id },
        data: { state: 'ok', lastCheckedAt: new Date() },
      });
      const before = await cipherOf(id);

      const res = await send(teams.a.admin, 'patch', `/connections/${id}`, {
        name: 'Código da Acme',
        baseUrl: null,
        token: SECRET,
      });
      expect(res.body).toMatchObject({ state: 'unchecked', lastCheckedAt: null });
      const after = await cipherOf(id);
      expect(after).not.toBe(before);
      const ring = parseKeyRing(process.env.CONNECTION_ENCRYPTION_KEY as string, 1);
      expect(decryptToken(after, ring, id)).toBe(SECRET);
    });

    it('endereço inalterado não é reconferido; endereço novo é', async () => {
      const { id } = await made({ baseUrl: 'https://git.acme.example' });
      hostResolver = async () => {
        throw new Error('DNS fora do ar');
      };
      const same = await send(teams.a.admin, 'patch', `/connections/${id}`, {
        name: 'Outro',
        baseUrl: 'https://git.acme.example',
      });
      expect(same.status).toBe(200);
      const changed = await send(teams.a.admin, 'patch', `/connections/${id}`, {
        name: 'Outro',
        baseUrl: 'https://outro.acme.example',
      });
      expect(changed.status).toBe(400);
    });

    it('plataforma fora do registro: o endereço novo ainda passa pela proteção contra SSRF', async () => {
      const row = await seed(teams.a, 'Antiga', { provider: 'saiu_do_registro' });
      const body = { name: 'Antiga', baseUrl: 'https://interno.acme.example' };
      const res = await send(teams.a.admin, 'patch', `/connections/${row.id}`, body);
      expect(res.status).toBe(400);
      expect(apiErrorSchema.parse(res.body).fields).toHaveProperty('baseUrl');
      const ok = await send(teams.a.admin, 'patch', `/connections/${row.id}`, {
        ...body,
        baseUrl: 'https://git.acme.example',
      });
      expect(ok.status).toBe(200);
    });

    it('membro não edita; conexão de outra equipe e id inválido são "não encontrada"', async () => {
      const { id } = await made();
      const body = { name: 'X', baseUrl: null };
      expect((await send(teams.a.member, 'patch', `/connections/${id}`, body)).status).toBe(403);
      for (const target of [id, 'nao-e-uuid']) {
        const res = await send(teams.b.admin, 'patch', `/connections/${target}`, body);
        expect(res.status).toBe(404);
        expect(res.body).toEqual(NOT_FOUND);
      }
      expect((await prisma.connection.findUniqueOrThrow({ where: { id } })).name).toBe(
        'Código da Acme',
      );
    });
  });

  describe('DELETE /connections/:id', () => {
    it('admin remove; membro e outra equipe não', async () => {
      const row = await seed(teams.a, 'Para remover');
      expect((await send(teams.a.member, 'delete', `/connections/${row.id}`)).status).toBe(403);
      expect((await send(teams.b.admin, 'delete', `/connections/${row.id}`)).status).toBe(404);
      expect(await prisma.connection.count()).toBe(1);

      const res = await send(teams.a.admin, 'delete', `/connections/${row.id}`);
      expect(res.status).toBe(200);
      expect(await prisma.connection.count()).toBe(0);
      expect((await send(teams.a.admin, 'delete', `/connections/${row.id}`)).status).toBe(404);
    });

    it('recusa remover conexão em uso por projeto, até arquivado, e diz quais', async () => {
      const row = await seed(teams.a, 'Em uso');
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { codeConnectionId: row.id },
      });
      const archived = await prisma.project.create({
        data: {
          teamId: teams.a.team.id,
          name: 'Antigo',
          slug: 'antigo',
          codeConnectionId: row.id,
          archivedAt: new Date(),
        },
      });

      const res = await send(teams.a.admin, 'delete', `/connections/${row.id}`);
      expect(res.status).toBe(409);
      expect(apiErrorSchema.parse(res.body)).toMatchObject({ code: 'CONFLICT' });
      expect(res.body.message).toContain('em uso por 2 projetos (Antigo, Projeto Acme)');
      expect(await prisma.connection.count()).toBe(1);

      // Soltando o último projeto, a remoção passa.
      await prisma.project.updateMany({ data: { codeConnectionId: null } });
      expect((await send(teams.a.admin, 'delete', `/connections/${row.id}`)).status).toBe(200);
      expect(archived.id).toBeDefined();
    });

    it('o banco também recusa (chave estrangeira, sem cascata)', async () => {
      const row = await seed(teams.a, 'Em uso');
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { trackerConnectionId: row.id },
      });
      await expect(prisma.connection.delete({ where: { id: row.id } })).rejects.toMatchObject({
        code: 'P2003',
      });
    });
  });

  describe('POST /connections/:id/test', () => {
    async function made(token: string, extra: object = {}) {
      const res = await create(teams.a.admin, valid({ token, ...extra }));
      return connectionViewSchema.parse(res.body);
    }
    const test = (person: Person, id: string) => send(person, 'post', `/connections/${id}/test`);

    it.each([
      ['valido', 'ok'],
      ['invalido', 'invalid_credential'],
      ['sem-acesso', 'no_access'],
      ['limite', 'rate_limited'],
    ])('token %s deixa a conexão em %s e registra a verificação', async (token, state) => {
      const { id } = await made(token);
      const res = await test(teams.a.admin, id);
      expect(res.status).toBe(200);
      expect(res.body.state).toBe(state);
      expect(res.body.lastCheckedAt).not.toBeNull();
    });

    it('plataforma fora do ar: 409, estado e token intactos', async () => {
      const { id } = await made('fora-do-ar');
      const res = await test(teams.a.admin, id);
      expect(res.status).toBe(409);
      expect(res.text).not.toContain('fora-do-ar');
      expect(await prisma.connection.findUniqueOrThrow({ where: { id } })).toMatchObject({
        state: 'unchecked',
        lastCheckedAt: null,
      });
    });

    it('plataforma sem adaptador: 409 com mensagem própria', async () => {
      const { id } = await made(TOKEN, { provider: 'falsa_sem_adaptador' });
      const res = await test(teams.a.admin, id);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'O teste de conexão desta plataforma ainda não está disponível.',
      );
    });

    it('credencial ilegível (chave perdida): 409 com mensagem própria, não culpa a plataforma', async () => {
      const row = await seed(teams.a, 'Quebrada'); // credentialCipher: 'x'
      const res = await test(teams.a.admin, row.id);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'Não foi possível abrir o token salvo. Edite a conexão e cole o token de novo.',
      );
    });

    it('membro e outra equipe não testam', async () => {
      const { id } = await made(TOKEN);
      expect((await test(teams.a.member, id)).status).toBe(403);
      expect((await test(teams.b.admin, id)).status).toBe(404);
    });
  });
});
