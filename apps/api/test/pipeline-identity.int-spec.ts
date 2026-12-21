import { randomUUID } from 'node:crypto';
import { apiErrorSchema } from '@env/shared';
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
});
