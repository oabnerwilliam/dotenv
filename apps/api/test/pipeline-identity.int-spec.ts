import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  INGEST_REPOSITORIES_MAX,
  ingestRepositorySchema,
  pipelineNoticeViewSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import {
  base64url,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  type JWTVerifyGetKey,
  SignJWT,
  type CryptoKey,
} from 'jose';
import request from 'supertest';
import { ProviderRegistry, createProviders } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { generateIngestToken } from '../src/pipeline-notice/ingest-token';
import { ObservationApplier } from '../src/pipeline-notice/observation-applier';
import { PrismaService } from '../src/prisma/prisma.service';
import { ENV, type Env } from '../src/config/env';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const AUDIENCE = 'https://env.acme.example';
const KEY_ID = 'chave-de-teste-da-plataforma';
const UNAUTHORIZED = { code: 'UNAUTHENTICATED', message: 'Token de ingestão inválido.' };
const NOTICE = { environment: 'lyra', service: 'api', branch: 'feat/ABC-12-frete' };

// Aviso do pipeline pela identidade do job (fase 4, história 02). Os blocos seguem as tarefas da
// história: a tabela (A2), o aviso autenticado (A4) e a administração no painel (A5).
describe('aviso do pipeline por identidade', () => {
  const identity = createIdentityStub();
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  // As chaves da plataforma de pipeline, de mentira: um par RS256 local; `keysDown` as derruba.
  let platformKey: CryptoKey;
  let strangerKey: CryptoKey;
  let keysDown = false;
  let issuer: string;
  let providerId: string;
  const previousPublicUrl = process.env.PUBLIC_API_URL;

  beforeAll(async () => {
    // A audiência do JWT é o endereço público desta instalação.
    process.env.PUBLIC_API_URL = AUDIENCE;
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    const pair = await generateKeyPair('RS256');
    platformKey = pair.privateKey;
    strangerKey = (await generateKeyPair('RS256')).privateKey;
    const local = createLocalJWKSet({
      keys: [{ ...(await exportJWK(pair.publicKey)), kid: KEY_ID, alg: 'RS256', use: 'sig' }],
    });
    const keys: JWTVerifyGetKey = async (header, token) => {
      if (keysDown) throw new Error('chaves fora do ar');
      return local(header, token);
    };
    const registry = new ProviderRegistry(createProviders(undefined, keys));
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(identity)
        .overrideProvider(ProviderRegistry)
        .useValue(registry),
    );
    prisma = app.get(PrismaService);
    const [first] = registry.identityVerifiers();
    issuer = first?.verifier.issuer ?? '';
    providerId = first?.id ?? '';
  });

  beforeEach(async () => {
    keysDown = false;
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
    if (previousPublicUrl === undefined) delete process.env.PUBLIC_API_URL;
    else process.env.PUBLIC_API_URL = previousPublicUrl;
  });

  // O JWT da identidade do job, como a plataforma o assinaria. `claims` com `undefined` remove.
  async function signJwt(
    claims: JWTPayload = {},
    { key = platformKey, alg = 'RS256' }: { key?: CryptoKey; alg?: string } = {},
  ) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({
      iss: issuer,
      aud: AUDIENCE,
      sub: 'repo:acme/atlas-api:ref:refs/heads/main',
      iat: now,
      exp: now + 600,
      repository: 'acme/atlas-api',
      repository_id: '1296269',
      repository_owner_id: '583231',
      ...claims,
    })
      .setProtectedHeader({ alg, kid: KEY_ID })
      .sign(key);
  }

  async function send(
    person: { supabaseId: string },
    method: 'get' | 'post' | 'delete',
    path: string,
    body?: object,
  ) {
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    const call = request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`);
    return body ? call.send(body) : call;
  }

  function notify(authorization: string | null, projectId: string | null, body: unknown = NOTICE) {
    let call = request(app.getHttpServer()).post('/ingest/deploys');
    if (authorization !== null) call = call.set('Authorization', authorization);
    if (projectId !== null) call = call.set('X-Project-Id', projectId);
    return call.send(body as object);
  }

  const notifyAs = async (projectId: string | null, claims?: JWTPayload, body?: unknown) =>
    notify(`Bearer ${await signJwt(claims)}`, projectId, body);

  const authorize = (
    project: { id: string; teamId?: string },
    team: { id: string },
    name = 'Acme/Atlas-API',
    extra: object = {},
  ) =>
    prisma.ingestRepository.create({
      data: {
        teamId: team.id,
        projectId: project.id,
        provider: providerId,
        name,
        nameKey: name.toLowerCase(),
        ...extra,
      },
    });
  const observations = (projectId: string) =>
    prisma.deployObservation.findMany({ where: { projectId } });
  const expectRefused = (response: request.Response) => {
    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(response.body)).toMatchObject(UNAUTHORIZED);
  };

  describe('tabela dos repositórios autorizados', () => {
    const add = (projectId: string, teamId: string, nameKey: string, provider = 'a') =>
      prisma.ingestRepository.create({
        data: { teamId, projectId, provider, name: nameKey, nameKey },
      });

    it('o mesmo nome no mesmo projeto e plataforma viola a unicidade', async () => {
      const { project, team } = teams.a;
      await add(project.id, team.id, 'acme/atlas-api');

      await expect(add(project.id, team.id, 'acme/atlas-api')).rejects.toMatchObject({
        code: 'P2002',
      });
    });

    it('o mesmo nome vale em outro projeto, em outra plataforma e em outra equipe', async () => {
      const { project, team } = teams.a;
      await add(project.id, team.id, 'acme/atlas-api');
      const other = await prisma.project.create({
        data: { teamId: team.id, name: 'Outro', slug: 'outro' },
      });

      await expect(add(other.id, team.id, 'acme/atlas-api')).resolves.toBeDefined();
      await expect(add(project.id, team.id, 'acme/atlas-api', 'b')).resolves.toBeDefined();
      await expect(
        add(teams.b.project.id, teams.b.team.id, 'acme/atlas-api'),
      ).resolves.toBeDefined();
    });
  });

  describe('POST /ingest/deploys com o JWT do job', () => {
    it('primeiro aviso: 202, grava na equipe e no projeto certos e confirma o repositório', async () => {
      const { project, team } = teams.a;
      await prisma.environment.create({
        data: { projectId: project.id, name: 'lyra', slug: 'lyra', type: 'internal' },
      });
      await authorize(project, team);

      const response = await notifyAs(project.id);

      expect(response.status).toBe(202);
      expect(response.body).toMatchObject({ environmentMatched: true, serviceMatched: false });
      const [saved] = await observations(project.id);
      expect(saved).toMatchObject({ teamId: team.id, projectId: project.id, source: 'pipeline' });
      const row = await prisma.ingestRepository.findFirstOrThrow({
        where: { projectId: project.id },
      });
      expect(row).toMatchObject({ externalId: '1296269', ownerId: '583231' });
      expect(row.lastUsedAt).not.toBeNull();
    });

    it('o segundo aviso, com os mesmos números, também vale', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);

      expect((await notifyAs(project.id)).status).toBe(202);
      const second = await notifyAs(project.id, undefined, { ...NOTICE, branch: 'main' });

      expect(second.status).toBe(202);
      expect(await observations(project.id)).toHaveLength(2);
    });

    it('a caixa do nome cadastrado não importa para o primeiro aviso', async () => {
      const { project, team } = teams.a;
      await authorize(project, team, 'ACME/ATLAS-api');

      expect((await notifyAs(project.id)).status).toBe(202);
    });

    it('sem X-Project-Id, com UUID inexistente, projeto arquivado ou de outra equipe: 401 igual e nada gravado', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);
      const archived = await prisma.project.create({
        data: { teamId: team.id, name: 'Antigo', slug: 'antigo', archivedAt: new Date() },
      });
      await authorize(archived, team);
      const bodies: unknown[] = [];

      for (const projectId of [null, randomUUID(), 'não-é-uuid', archived.id, teams.b.project.id]) {
        const response = await notifyAs(projectId);
        expectRefused(response);
        bodies.push(response.body);
      }

      expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('repositório cadastrado só em outro projeto: o aviso que cita o projeto sem cadastro é recusado', async () => {
      const { project, team } = teams.a;
      const other = await prisma.project.create({
        data: { teamId: team.id, name: 'Outro', slug: 'outro' },
      });
      await authorize(other, team);
      await authorize(teams.b.project, teams.b.team);

      expectRefused(await notifyAs(project.id));
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('duas equipes com o mesmo repositório: cada aviso cai só no projeto citado', async () => {
      await authorize(teams.a.project, teams.a.team);
      await authorize(teams.b.project, teams.b.team);

      expect((await notifyAs(teams.b.project.id)).status).toBe(202);

      expect(await observations(teams.a.project.id)).toHaveLength(0);
      expect(await observations(teams.b.project.id)).toHaveLength(1);
      const untouched = await prisma.ingestRepository.findFirstOrThrow({
        where: { projectId: teams.a.project.id },
      });
      expect(untouched).toMatchObject({ externalId: null, lastUsedAt: null });
    });

    it('repositório recriado com o mesmo nome (outro número): 401; renomeado (mesmo número): 202', async () => {
      const { project, team } = teams.a;
      await authorize(project, team, 'Acme/Atlas-API', { externalId: '999', ownerId: '583231' });

      expectRefused(await notifyAs(project.id));
      expectRefused(await notifyAs(project.id, { repository_owner_id: '1' }));

      await prisma.ingestRepository.deleteMany();
      await authorize(project, team, 'Acme/Nome-Antigo', {
        externalId: '1296269',
        ownerId: '583231',
      });
      const renamed = await notifyAs(project.id, { repository: 'acme/nome-novo' });

      expect(renamed.status).toBe(202);
      expect(await observations(project.id)).toHaveLength(1);
    });

    it('renomeado com o nome novo também cadastrado: o cadastro confirmado é o que recebe o aviso', async () => {
      const { project, team } = teams.a;
      const old = await authorize(project, team, 'Acme/Nome-Antigo', {
        externalId: '1296269',
        ownerId: '583231',
      });
      const fresh = await authorize(project, team, 'Acme/Nome-Novo');

      const response = await notifyAs(project.id, { repository: 'acme/nome-novo' });

      expect(response.status).toBe(202);
      const rows = await prisma.ingestRepository.findMany({ orderBy: { createdAt: 'asc' } });
      expect(rows.find((row) => row.id === old.id)?.lastUsedAt).not.toBeNull();
      expect(rows.find((row) => row.id === fresh.id)).toMatchObject({
        externalId: null,
        lastUsedAt: null,
      });
    });

    it('um repositório já confirmado não aceita outro por ter o mesmo nome', async () => {
      const { project, team } = teams.a;
      await authorize(project, team, 'Acme/Atlas-API', { externalId: '999', ownerId: '583231' });

      expectRefused(await notifyAs(project.id, { repository_id: '2' }));
    });

    it.each([
      ['expirado', { exp: Math.floor(Date.now() / 1000) - 3600 }],
      ['audiência de outro serviço', { aud: 'https://outro-env.example' }],
      ['emissor desconhecido', { iss: 'https://emissor.desconhecido.example' }],
      ['sem repository_id', { repository_id: undefined }],
    ])('JWT %s: 401 e nada gravado', async (_name, claims) => {
      const { project, team } = teams.a;
      await authorize(project, team);

      expectRefused(await notifyAs(project.id, claims));
      expect(await prisma.deployObservation.count()).toBe(0);
      const row = await prisma.ingestRepository.findFirstOrThrow();
      expect(row.externalId).toBeNull();
    });

    it('JWT assinado por outra chave, alg none e HS256: 401', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);
      const claims = {
        iss: issuer,
        aud: AUDIENCE,
        sub: 's',
        exp: Math.floor(Date.now() / 1000) + 600,
      };
      const noneHeader = base64url.encode(JSON.stringify({ alg: 'none', kid: KEY_ID }));
      const none = `${noneHeader}.${base64url.encode(JSON.stringify({ ...claims, repository: 'acme/atlas-api', repository_id: '1296269', repository_owner_id: '583231' }))}.`;
      const hs256 = await new SignJWT({
        ...claims,
        repository: 'acme/atlas-api',
        repository_id: '1296269',
        repository_owner_id: '583231',
      })
        .setProtectedHeader({ alg: 'HS256', kid: KEY_ID })
        .sign(new TextEncoder().encode('segredo-de-teste-com-32-bytes-ou-mais!!'));

      expectRefused(await notify(`Bearer ${await signJwt({}, { key: strangerKey })}`, project.id));
      expectRefused(await notify(`Bearer ${none}`, project.id));
      expectRefused(await notify(`Bearer ${hs256}`, project.id));
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('cabeçalho Authorization de 5000 caracteres: 401', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);
      const huge = `Bearer ${'a'.repeat(2400)}.${'b'.repeat(2400)}.${'c'.repeat(100)}`;

      expectRefused(await notify(huge, project.id));
    });

    it('as chaves da plataforma fora do ar: 500 e nada gravado', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);
      const jwt = await signJwt();
      keysDown = true;

      const response = await notify(`Bearer ${jwt}`, project.id);

      expect(response.status).toBe(500);
      expect(await prisma.deployObservation.count()).toBe(0);
      expect(await prisma.ingestRepository.count({ where: { externalId: { not: null } } })).toBe(0);
    });

    it('repositório removido entre a conferência e a gravação: 401 e nenhuma observação', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);
      // Remove o repositório depois de a conferência o encontrar e antes da gravação terminar: o
      // aplicador roda dentro da transação do aviso, logo antes da reconferência.
      const applier = app.get(ObservationApplier);
      const original = applier.apply.bind(applier);
      const spy = jest.spyOn(applier, 'apply').mockImplementationOnce(async (...args) => {
        await prisma.ingestRepository.deleteMany();
        return original(...args);
      });

      const response = await notifyAs(project.id);
      const applied = spy.mock.calls.length;
      spy.mockRestore();

      expect(applied).toBe(1);
      expectRefused(response);
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('corpo inválido de quem não se autenticou: 401, não conselho de validação', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);

      expectRefused(await notify('Bearer a.b.c', project.id, {}));
      expectRefused(
        await notify(`Bearer ${await signJwt({}, { key: strangerKey })}`, project.id, {}),
      );
      expectRefused(await notifyAs(randomUUID(), undefined, {}));
    });

    it('o corpo inválido de quem se autenticou recebe o conselho de validação (400)', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);

      expect((await notifyAs(project.id, undefined, {})).status).toBe(400);
    });
  });

  // Fase 4, história 03: sem o X-Project-Id, o aviso vale só para um repositório já confirmado pelo
  // número, em exatamente um projeto ativo. Cadastro só por nome nunca conta (ADR 0015).
  describe('POST /ingest/deploys com o JWT do job, sem o projeto', () => {
    const confirmed = { externalId: '1296269', ownerId: '583231' };

    it('repositório confirmado em um só projeto: 202, grava no projeto certo e marca o uso', async () => {
      const { project, team } = teams.a;
      const row = await authorize(project, team, 'Acme/Atlas-API', confirmed);

      const response = await notifyAs(null);

      expect(response.status).toBe(202);
      const [saved] = await observations(project.id);
      expect(saved).toMatchObject({ teamId: team.id, projectId: project.id, source: 'pipeline' });
      const after = await prisma.ingestRepository.findUniqueOrThrow({ where: { id: row.id } });
      expect(after.lastUsedAt).not.toBeNull();
    });

    it('só cadastrado, sem o primeiro aviso: 401, nada gravado e o cadastro segue sem números', async () => {
      const { project, team } = teams.a;
      await authorize(project, team);

      expectRefused(await notifyAs(null));

      expect(await prisma.deployObservation.count()).toBe(0);
      const row = await prisma.ingestRepository.findFirstOrThrow();
      expect(row).toMatchObject({ externalId: null, ownerId: null, lastUsedAt: null });
    });

    it('confirmado em dois projetos, da mesma equipe ou de equipes diferentes: 401 e nada gravado', async () => {
      const { project, team } = teams.a;
      const other = await prisma.project.create({
        data: { teamId: team.id, name: 'Outro', slug: 'outro' },
      });
      await authorize(project, team, 'Acme/Atlas-API', confirmed);
      await authorize(other, team, 'Acme/Atlas-API', confirmed);
      expectRefused(await notifyAs(null));

      await prisma.ingestRepository.deleteMany({ where: { projectId: other.id } });
      await authorize(teams.b.project, teams.b.team, 'Acme/Atlas-API', confirmed);
      expectRefused(await notifyAs(null));

      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('com o projeto citado, o mesmo repositório confirmado em dois projetos continua valendo', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);
      await authorize(teams.b.project, teams.b.team, 'Acme/Atlas-API', confirmed);

      expect((await notifyAs(teams.b.project.id)).status).toBe(202);

      expect(await observations(teams.a.project.id)).toHaveLength(0);
      expect(await observations(teams.b.project.id)).toHaveLength(1);
    });

    it('cadastro de nome alheio, ainda sem confirmar, não captura nem bloqueia o repositório confirmado', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);
      const squatter = await authorize(teams.b.project, teams.b.team, 'Acme/Atlas-API');

      const response = await notifyAs(null);

      expect(response.status).toBe(202);
      expect(await observations(teams.a.project.id)).toHaveLength(1);
      expect(await observations(teams.b.project.id)).toHaveLength(0);
      const untouched = await prisma.ingestRepository.findUniqueOrThrow({
        where: { id: squatter.id },
      });
      expect(untouched).toMatchObject({ externalId: null, ownerId: null, lastUsedAt: null });
    });

    it('cadastro de nome alheio sozinho, sem confirmar: o aviso sem projeto é recusado e não o confirma', async () => {
      const squatter = await authorize(teams.b.project, teams.b.team, 'Acme/Atlas-API');

      expectRefused(await notifyAs(null));

      const untouched = await prisma.ingestRepository.findUniqueOrThrow({
        where: { id: squatter.id },
      });
      expect(untouched.externalId).toBeNull();
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('projeto arquivado não conta: sozinho dá 401; com outro projeto ativo, vale o ativo', async () => {
      const { project, team } = teams.a;
      const archived = await prisma.project.create({
        data: { teamId: team.id, name: 'Antigo', slug: 'antigo', archivedAt: new Date() },
      });
      await authorize(archived, team, 'Acme/Atlas-API', confirmed);
      expectRefused(await notifyAs(null));

      await authorize(project, team, 'Acme/Atlas-API', confirmed);
      expect((await notifyAs(null)).status).toBe(202);

      expect(await observations(archived.id)).toHaveLength(0);
      expect(await observations(project.id)).toHaveLength(1);
    });

    it('repositório recriado (outro número) dá 401; renomeado (mesmo número) dá 202', async () => {
      const { project, team } = teams.a;
      await authorize(project, team, 'Acme/Atlas-API', { externalId: '999', ownerId: '583231' });
      expectRefused(await notifyAs(null));
      expectRefused(await notifyAs(null, { repository_owner_id: '1' }));

      await prisma.ingestRepository.deleteMany();
      await authorize(project, team, 'Acme/Nome-Antigo', confirmed);

      expect((await notifyAs(null, { repository: 'acme/nome-novo' })).status).toBe(202);
    });

    it('mesmo número de repositório, mas outro dono (transferido): 401, sem projeto', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', {
        externalId: '1296269',
        ownerId: '999',
      });

      expectRefused(await notifyAs(null));
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('cabeçalho citado que não é um UUID ou vem vazio não cai no caminho sem projeto', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);

      expectRefused(await notifyAs('não-é-uuid'));
      expectRefused(await notifyAs(''));

      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('cabeçalho citando outro projeto, sem o repositório, continua recusado', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);

      expectRefused(await notifyAs(teams.b.project.id));
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('JWT inválido sem projeto: 401 igual, sem consultar cadastros', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);

      expectRefused(await notify(`Bearer ${await signJwt({}, { key: strangerKey })}`, null));
      expectRefused(await notifyAs(null, { aud: 'https://outro-env.example' }));
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('as chaves da plataforma fora do ar: 500 e nada gravado', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);
      const jwt = await signJwt();
      keysDown = true;

      expect((await notify(`Bearer ${jwt}`, null)).status).toBe(500);
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('repositório removido entre a conferência e a gravação: 401 e nenhuma observação', async () => {
      await authorize(teams.a.project, teams.a.team, 'Acme/Atlas-API', confirmed);
      const applier = app.get(ObservationApplier);
      const original = applier.apply.bind(applier);
      const spy = jest.spyOn(applier, 'apply').mockImplementationOnce(async (...args) => {
        await prisma.ingestRepository.deleteMany();
        return original(...args);
      });

      const response = await notifyAs(null);
      const applied = spy.mock.calls.length;
      spy.mockRestore();

      expect(applied).toBe(1);
      expectRefused(response);
      expect(await prisma.deployObservation.count()).toBe(0);
    });
  });

  describe('POST /ingest/deploys com o token do projeto', () => {
    it('continua valendo, com ou sem X-Project-Id (o cabeçalho é ignorado)', async () => {
      const { project, team } = teams.a;
      const { token, hash, prefix } = generateIngestToken();
      await prisma.ingestToken.create({
        data: { teamId: team.id, projectId: project.id, tokenHash: hash, prefix },
      });

      const plain = await notify(`Bearer ${token}`, null);
      const withHeader = await notify(`Bearer ${token}`, teams.b.project.id, {
        ...NOTICE,
        branch: 'main',
      });

      expect(plain.status).toBe(202);
      expect(withHeader.status).toBe(202);
      expect(await observations(project.id)).toHaveLength(2);
      expect(await observations(teams.b.project.id)).toHaveLength(0);
    });
  });

  describe('painel: repositórios autorizados', () => {
    const base = (slug: string) => `/projects/${slug}/pipeline-notice`;
    const add = (person: { supabaseId: string }, slug: string, name: string, provider?: string) =>
      send(person, 'post', `${base(slug)}/repositories`, {
        provider: provider ?? providerId,
        name,
      });
    const view = (person: { supabaseId: string }, slug: string) => send(person, 'get', base(slug));

    it('o admin cadastra: 201, nome como digitado, ainda sem confirmação', async () => {
      const response = await add(teams.a.admin, teams.a.project.slug, ' Acme/Atlas-API ');

      expect(response.status).toBe(201);
      expect(ingestRepositorySchema.parse(response.body)).toMatchObject({
        provider: providerId,
        name: 'Acme/Atlas-API',
        confirmed: false,
        lastUsedAt: null,
      });
      expect(response.body.providerLabel).toEqual(expect.any(String));
      const row = await prisma.ingestRepository.findFirstOrThrow();
      expect(row).toMatchObject({
        teamId: teams.a.team.id,
        projectId: teams.a.project.id,
        nameKey: 'acme/atlas-api',
        externalId: null,
      });
    });

    it('o GET traz a identidade: identificador do projeto, plataformas e repositórios', async () => {
      await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');

      const response = await view(teams.a.member, teams.a.project.slug);

      expect(response.status).toBe(200);
      const { identity: seen } = pipelineNoticeViewSchema.parse(response.body);
      expect(seen.available).toBe(true);
      expect(seen.projectId).toBe(teams.a.project.id);
      expect(seen.providers).toEqual([{ id: providerId, label: expect.any(String) }]);
      expect(seen.repositories.map((item) => item.name)).toEqual(['Acme/Atlas-API']);
    });

    it('com o trecho sem segredo, citando o projeto, quando disponível', async () => {
      const response = await view(teams.a.member, teams.a.project.slug);
      const { snippets } = pipelineNoticeViewSchema.parse(response.body);

      const oidc = snippets.filter((snippet) => snippet.code.includes('id-token: write'));
      // O trecho com o projeto e, logo depois, o exemplo mínimo (os identificadores citam a marca,
      // que só os adaptadores podem escrever).
      expect(oidc.map((snippet) => snippet.id)).toEqual([
        expect.stringMatching(/_oidc$/),
        expect.stringMatching(/_oidc_minimo$/),
      ]);
      expect(oidc[0]?.code).toContain(`project: '${teams.a.project.id}'`);
      // O exemplo mínimo (ADR 0015) não cita o projeto nem o endereço.
      expect(oidc[1]?.code).not.toContain(teams.a.project.id);
      expect(oidc[1]?.code).not.toMatch(/^\s*(url|project|token):/m);
      expect(snippets).toHaveLength(6);
    });

    it('depois do primeiro aviso o repositório aparece confirmado e usado; os números nunca saem', async () => {
      await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');
      await notifyAs(teams.a.project.id);

      const response = await view(teams.a.admin, teams.a.project.slug);

      const [item] = pipelineNoticeViewSchema.parse(response.body).identity.repositories;
      expect(item).toMatchObject({ confirmed: true });
      expect(item?.lastUsedAt).not.toBeNull();
      expect(response.text).not.toContain('1296269');
      expect(response.text).not.toContain('583231');
      expect(response.text).not.toMatch(/externalId|ownerId/);
    });

    it('sem PUBLIC_API_URL a identidade fica indisponível: sem listas e sem o trecho', async () => {
      await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');
      const env = app.get<Env>(ENV);
      const previous = env.PUBLIC_API_URL;
      env.PUBLIC_API_URL = undefined;
      try {
        const response = await view(teams.a.admin, teams.a.project.slug);

        const body = pipelineNoticeViewSchema.parse(response.body);
        expect(body.identity).toEqual({
          available: false,
          projectId: teams.a.project.id,
          providers: [],
          repositories: [],
        });
        expect(body.snippets).toHaveLength(4);
      } finally {
        env.PUBLIC_API_URL = previous;
      }
    });

    it('membro não cadastra nem remove (403); admin de outra equipe não vê o projeto (404)', async () => {
      const created = await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');
      const id = (created.body as { id: string }).id;

      expect((await add(teams.a.member, teams.a.project.slug, 'Acme/Outro')).status).toBe(403);
      expect(
        (await send(teams.a.member, 'delete', `${base(teams.a.project.slug)}/repositories/${id}`))
          .status,
      ).toBe(403);
      expect((await add(teams.b.admin, teams.a.project.slug, 'Acme/Outro')).status).toBe(404);
      expect(
        (await send(teams.b.admin, 'delete', `${base(teams.a.project.slug)}/repositories/${id}`))
          .status,
      ).toBe(404);
      expect(await prisma.ingestRepository.count()).toBe(1);
    });

    it('repetido (outra caixa) e além do limite: 409 em português', async () => {
      await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');

      const repeated = await add(teams.a.admin, teams.a.project.slug, 'ACME/atlas-api');

      expect(repeated.status).toBe(409);
      expect(apiErrorSchema.parse(repeated.body).code).toBe('CONFLICT');
      expect(repeated.body.message).toMatch(/já está autorizado/);

      for (let i = 1; i < INGEST_REPOSITORIES_MAX; i += 1) {
        expect((await add(teams.a.admin, teams.a.project.slug, `Acme/Servico-${i}`)).status).toBe(
          201,
        );
      }
      const eleventh = await add(teams.a.admin, teams.a.project.slug, 'Acme/Servico-extra');
      expect(eleventh.status).toBe(409);
      expect(eleventh.body.message).toMatch(/10/);
      expect(await prisma.ingestRepository.count()).toBe(INGEST_REPOSITORIES_MAX);
    });

    it('o limite é por projeto: outro projeto da equipe cadastra normalmente', async () => {
      const other = await prisma.project.create({
        data: { teamId: teams.a.team.id, name: 'Outro', slug: 'outro' },
      });
      for (let i = 0; i < INGEST_REPOSITORIES_MAX; i += 1) {
        await authorize(teams.a.project, teams.a.team, `Acme/Servico-${i}`);
      }

      expect((await add(teams.a.admin, other.slug, 'Acme/Servico-0')).status).toBe(201);
    });

    it('plataforma desconhecida e nome inválido: 400 com o campo', async () => {
      const unknown = await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API', 'inventada');
      expect(unknown.status).toBe(400);
      expect(apiErrorSchema.parse(unknown.body).fields).toHaveProperty('provider');

      for (const name of ['atlas-api', 'a/b/c', '../x', 'Acme/ Atlas', '   ', 'a'.repeat(201)]) {
        const invalid = await add(teams.a.admin, teams.a.project.slug, name);
        expect(invalid.status).toBe(400);
        expect(apiErrorSchema.parse(invalid.body).fields).toHaveProperty('name');
      }
      expect(await prisma.ingestRepository.count()).toBe(0);
    });

    it('remover vale na hora: o aviso seguinte é recusado', async () => {
      const created = await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API');
      expect((await notifyAs(teams.a.project.id)).status).toBe(202);

      const removed = await send(
        teams.a.admin,
        'delete',
        `${base(teams.a.project.slug)}/repositories/${(created.body as { id: string }).id}`,
      );

      expect(removed.status).toBe(204);
      expectRefused(await notifyAs(teams.a.project.id, undefined, { ...NOTICE, branch: 'main' }));
      expect(await prisma.ingestRepository.count()).toBe(0);
    });

    it('remover um id de outro projeto ou de outra equipe: 404 e nada some', async () => {
      const other = await prisma.project.create({
        data: { teamId: teams.a.team.id, name: 'Outro', slug: 'outro' },
      });
      const inOther = await authorize(other, teams.a.team, 'Acme/Outro');
      const inTeamB = await authorize(teams.b.project, teams.b.team, 'Acme/Vega');

      for (const id of [inOther.id, inTeamB.id, randomUUID(), 'nao-e-uuid']) {
        const response = await send(
          teams.a.admin,
          'delete',
          `${base(teams.a.project.slug)}/repositories/${id}`,
        );
        expect(response.status).toBe(404);
      }
      expect(await prisma.ingestRepository.count()).toBe(2);
    });

    it('um projeto arquivado: não encontrado', async () => {
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { archivedAt: new Date() },
      });

      expect((await add(teams.a.admin, teams.a.project.slug, 'Acme/Atlas-API')).status).toBe(404);
    });

    it('sem sessão: 401', async () => {
      const response = await request(app.getHttpServer())
        .post(`${base(teams.a.project.slug)}/repositories`)
        .send({ provider: providerId, name: 'Acme/Atlas-API' });

      expect(response.status).toBe(401);
    });
  });
});
