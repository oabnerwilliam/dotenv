import {
  apiErrorSchema,
  deployNoticeResultSchema,
  ingestTokenCreatedSchema,
  INGEST_TOKEN_PATTERN,
  OBSERVATIONS_PER_SOURCE,
  observationPageSchema,
  pipelineNoticeViewSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { ProviderRegistry } from '../src/adapters/registry';
import { JWKS } from '../src/auth/token-verifier';
import { generateIngestToken, hashIngestToken } from '../src/pipeline-notice/ingest-token';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = { supabaseId: string };

const UNAUTHORIZED = { code: 'UNAUTHENTICATED', message: 'Token de ingestão inválido.' };
const NOTICE = { environment: 'lyra', service: 'api', branch: 'feat/ABC-12-frete' };

// A suíte sobe o app e zera o banco a cada teste: numa rodada completa com a máquina carregada,
// 5 s não bastaram (portões da história 29).
jest.setTimeout(20_000);

describe('aviso do pipeline', () => {
  const identity = createIdentityStub();
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  // Toda resposta passa por aqui: nenhuma pode conter o hash de um token.
  const bodies: string[] = [];
  const secrets: string[] = [];

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(identity),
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
    for (const body of bodies) {
      for (const secret of secrets) expect(body).not.toContain(hashIngestToken(secret));
    }
  });

  async function send(
    person: Person,
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) {
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    const agent = request(app.getHttpServer());
    const call = agent[method](path).set('Authorization', `Bearer ${token}`);
    const response = await (body ? call.send(body) : call);
    bodies.push(response.text);
    return response;
  }

  const view = (person: Person, slug: string) =>
    send(person, 'get', `/projects/${slug}/pipeline-notice`);
  // A primeira página dos deploys recentes.
  const recent = async (person: Person, slug: string) => {
    const res = await send(person, 'get', `/projects/${slug}/deploy-observations`);
    return observationPageSchema.parse(res.body).items;
  };
  // Por padrão troca o token (`replace: true`); os testes da primeira geração mandam o corpo.
  const generate = (person: Person, slug: string, body: object = { replace: true }) =>
    send(person, 'post', `/projects/${slug}/pipeline-notice/token`, body);

  // Gera o token do projeto da equipe A como admin e o devolve.
  async function tokenOfA(): Promise<string> {
    const res = await generate(teams.a.admin, teams.a.project.slug);
    expect(res.status).toBe(200);
    const { token } = ingestTokenCreatedSchema.parse(res.body);
    secrets.push(token);
    return token;
  }

  function notify(token: string | null, body: unknown = NOTICE) {
    const pending = request(app.getHttpServer()).post('/ingest/deploys');
    const authed = token === null ? pending : pending.set('Authorization', `Bearer ${token}`);
    return authed.send(body as object).then((response) => {
      bodies.push(response.text);
      return response;
    });
  }

  const seedEnvironment = (extra: object = {}) =>
    prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'lyra',
        slug: 'lyra',
        type: 'internal',
        ...extra,
      },
    });
  const seedService = (name: string, order: number, extra: object = {}) =>
    prisma.service.create({
      data: { projectId: teams.a.project.id, name, baseBranch: 'main', order, ...extra },
    });
  const observations = (projectId = teams.a.project.id) =>
    prisma.deployObservation.findMany({ where: { projectId }, orderBy: { receivedAt: 'asc' } });

  describe('GET /projects/:project/pipeline-notice', () => {
    it('sem token: estado vazio, endereço, os quatro trechos e nenhum aviso', async () => {
      const res = await view(teams.a.member, teams.a.project.slug);
      expect(res.status).toBe(200);
      const body = pipelineNoticeViewSchema.parse(res.body);
      expect(body.token).toEqual({
        exists: false,
        prefix: null,
        createdAt: null,
        lastUsedAt: null,
      });
      expect(body.endpoint).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/ingest\/deploys$/);
      expect(await recent(teams.a.member, teams.a.project.slug)).toEqual([]);
      expect(body.snippets).toHaveLength(4);
      // O trecho da action pública (`notify-deploy`) leva só a base, porque a action acrescenta o
      // caminho do aviso; os trechos de curl levam o endereço completo.
      const base = body.endpoint.replace(/\/ingest\/deploys$/, '');
      const withAction = body.snippets.filter((snippet) => snippet.code.includes('notify-deploy'));
      expect(withAction).toHaveLength(1);
      expect(withAction[0]?.code).toContain(`'${base}'`);
      expect(withAction[0]?.code).not.toContain('/ingest/deploys');
      for (const snippet of body.snippets.filter((s) => !s.code.includes('notify-deploy'))) {
        expect(snippet.code).toContain(body.endpoint);
      }
    });

    it('com token: só o prefixo, nunca o valor nem o hash; avisos do mais novo ao mais antigo', async () => {
      const token = await tokenOfA();
      await seedEnvironment();
      await seedService('api', 1);
      await notify(token);
      await notify(token, { ...NOTICE, branch: 'main', deployedAt: '2026-12-06T10:00:00Z' });

      const res = await view(teams.a.admin, teams.a.project.slug);
      const body = pipelineNoticeViewSchema.parse(res.body);
      expect(body.token.exists).toBe(true);
      expect(body.token.prefix).toBe(token.slice(0, 9));
      expect(body.token.lastUsedAt).not.toBeNull();
      const items = await recent(teams.a.admin, teams.a.project.slug);
      expect(items.map((item) => item.branch)).toEqual(['main', 'feat/ABC-12-frete']);
      expect(items[0]).toMatchObject({
        environment: 'lyra',
        service: 'api',
        commit: null,
        environmentMatched: true,
        serviceMatched: true,
      });
      expect(res.text).not.toContain(token);
    });

    it('projeto de outra equipe ou inexistente: não encontrado', async () => {
      for (const slug of [teams.b.project.slug, 'nao-existe']) {
        const res = await view(teams.a.admin, slug);
        expect(res.status).toBe(404);
        expect(apiErrorSchema.parse(res.body).code).toBe('NOT_FOUND');
      }
    });

    it('não mostra os avisos de uma equipe para a outra', async () => {
      const token = await tokenOfA();
      await notify(token);
      expect(await recent(teams.b.admin, teams.b.project.slug)).toEqual([]);
    });

    it('sem sessão: 401', async () => {
      const res = await request(app.getHttpServer()).get(
        `/projects/${teams.a.project.slug}/pipeline-notice`,
      );
      expect(res.status).toBe(401);
    });
  });

  describe('POST /projects/:project/pipeline-notice/token', () => {
    it('admin gera: o valor vem uma vez e o banco guarda só o hash', async () => {
      const res = await generate(teams.a.admin, teams.a.project.slug);
      expect(res.status).toBe(200);
      const { token, state } = ingestTokenCreatedSchema.parse(res.body);
      secrets.push(token);
      expect(token).toMatch(INGEST_TOKEN_PATTERN);
      expect(state).toMatchObject({ exists: true, prefix: token.slice(0, 9), lastUsedAt: null });

      const row = await prisma.ingestToken.findFirstOrThrow({
        where: { projectId: teams.a.project.id },
      });
      expect(row.tokenHash).toBe(hashIngestToken(token));
      expect(row.teamId).toBe(teams.a.team.id);
      expect(JSON.stringify(row)).not.toContain(token);
    });

    it('gerar de novo troca o token: o antigo deixa de valer na hora', async () => {
      const first = await tokenOfA();
      expect((await notify(first)).status).toBe(202);

      const second = await tokenOfA();
      expect(second).not.toBe(first);
      expect(await prisma.ingestToken.count({ where: { projectId: teams.a.project.id } })).toBe(1);

      const old = await notify(first);
      expect(old.status).toBe(401);
      expect(old.body).toEqual(UNAUTHORIZED);
      expect((await notify(second)).status).toBe(202);
      // O uso do token novo recomeça do zero.
      const state = ingestTokenCreatedSchema.parse(
        (await generate(teams.a.admin, teams.a.project.slug)).body,
      ).state;
      expect(state.lastUsedAt).toBeNull();
    });

    it('sem `replace`, recusa se já existe token: o anterior continua valendo', async () => {
      const first = await tokenOfA();
      for (const body of [{}, { replace: false }]) {
        const res = await generate(teams.a.admin, teams.a.project.slug, body);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('STATE_CHANGED');
      }
      expect((await notify(first)).status).toBe(202);
    });

    it('sem token, gerar sem `replace` cria o primeiro', async () => {
      const res = await generate(teams.a.admin, teams.a.project.slug, {});
      expect(res.status).toBe(200);
      secrets.push(ingestTokenCreatedSchema.parse(res.body).token);
    });

    it('`replace` que não é booleano: 400', async () => {
      const res = await generate(teams.a.admin, teams.a.project.slug, { replace: 'sim' });
      expect(res.status).toBe(400);
    });

    it('duas primeiras gerações ao mesmo tempo: uma cria, a outra é recusada', async () => {
      const [one, two] = await Promise.all([
        generate(teams.a.admin, teams.a.project.slug, {}),
        generate(teams.a.admin, teams.a.project.slug, {}),
      ]);
      expect([one.status, two.status].sort()).toEqual([200, 409]);
      for (const res of [one, two]) {
        if (res.status === 200) secrets.push(ingestTokenCreatedSchema.parse(res.body).token);
      }
      expect(await prisma.ingestToken.count({ where: { projectId: teams.a.project.id } })).toBe(1);
    });

    it('membro não gera; admin de outra equipe não gera no projeto alheio', async () => {
      const member = await generate(teams.a.member, teams.a.project.slug);
      expect(member.status).toBe(403);
      const foreign = await generate(teams.b.admin, teams.a.project.slug);
      expect(foreign.status).toBe(404);
      expect(await prisma.ingestToken.count()).toBe(0);
    });

    it('projeto arquivado: não encontrado', async () => {
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { archivedAt: new Date() },
      });
      expect((await generate(teams.a.admin, teams.a.project.slug)).status).toBe(404);
    });

    it('duas gerações ao mesmo tempo deixam um token só, o da última a gravar', async () => {
      const [one, two] = await Promise.all([
        generate(teams.a.admin, teams.a.project.slug),
        generate(teams.a.admin, teams.a.project.slug),
      ]);
      expect([one.status, two.status]).toEqual([200, 200]);
      const tokens = [one, two].map((res) => ingestTokenCreatedSchema.parse(res.body).token);
      secrets.push(...tokens);
      const results = await Promise.all(tokens.map((token) => notify(token)));
      // Exatamente um dos dois ainda vale.
      expect(results.map((res) => res.status).sort()).toEqual([202, 401]);
    });
  });

  describe('POST /ingest/deploys', () => {
    it('token válido: 202, guarda a observação na equipe e no projeto do token', async () => {
      const token = await tokenOfA();
      const env = await seedEnvironment({ pipelineEnvironment: 'lyra-hml' });
      const service = await seedService('api', 1);

      const res = await notify(token, {
        environment: ' LYRA-HML ',
        service: 'API',
        branch: 'feat/ABC-12-frete',
        commit: 'A1B2C3D4',
        deployedAt: '2026-12-06T10:30:00Z',
      });
      expect(res.status).toBe(202);
      const result = deployNoticeResultSchema.parse(res.body);
      expect(result).toMatchObject({ environmentMatched: true, serviceMatched: true });

      const [row] = await observations();
      expect(row).toMatchObject({
        id: result.id,
        teamId: teams.a.team.id,
        projectId: teams.a.project.id,
        environmentId: env.id,
        serviceId: service.id,
        environmentName: 'LYRA-HML',
        serviceName: 'API',
        branch: 'feat/ABC-12-frete',
        commit: 'a1b2c3d4',
        source: 'pipeline',
      });
      expect(row?.deployedAt.toISOString()).toBe('2026-12-06T10:30:00.000Z');
    });

    it('branch digitada à mão não muda: o aviso só fica como detectado', async () => {
      const token = await tokenOfA();
      const env = await seedEnvironment();
      const service = await seedService('api', 1);
      await prisma.environmentService.create({
        data: { environmentId: env.id, serviceId: service.id, branch: 'main' },
      });
      await notify(token, { ...NOTICE, branch: 'feat/outra' });

      const after = await prisma.environmentService.findFirstOrThrow({
        where: { environmentId: env.id },
      });
      expect(after).toMatchObject({
        branch: 'main',
        branchOrigin: 'manual',
        detectedBranch: 'feat/outra',
        detectedOrigin: 'pipeline',
      });
      expect(await prisma.environment.findUniqueOrThrow({ where: { id: env.id } })).toMatchObject({
        usage: 'free',
        version: env.version,
      });
      expect(await prisma.event.count()).toBe(0);
    });

    it('sem o campo de pipeline, o ambiente casa pelo nome; o serviço, pelo repositório', async () => {
      const token = await tokenOfA();
      await seedEnvironment({ name: 'lyra' });
      await seedService('Serviço de Frete', 1, { repositoryExternalId: 'acme/frete-api' });
      const res = await notify(token, { ...NOTICE, service: 'ACME/frete-api' });
      expect(deployNoticeResultSchema.parse(res.body)).toMatchObject({
        environmentMatched: true,
        serviceMatched: true,
      });
    });

    it('ambiente com o campo de pipeline só casa por ele, não pelo nome', async () => {
      const token = await tokenOfA();
      await seedEnvironment({ name: 'lyra', pipelineEnvironment: 'hml' });
      const res = await notify(token);
      expect(deployNoticeResultSchema.parse(res.body).environmentMatched).toBe(false);
    });

    it('ambiente e serviço desconhecidos: aceita e marca sem correspondência', async () => {
      const token = await tokenOfA();
      const res = await notify(token);
      expect(res.status).toBe(202);
      expect(deployNoticeResultSchema.parse(res.body)).toMatchObject({
        environmentMatched: false,
        serviceMatched: false,
      });
      const [row] = await observations();
      expect(row).toMatchObject({ environmentId: null, serviceId: null, environmentName: 'lyra' });
    });

    it('ambiguidade, arquivado e curinga: nunca adivinha', async () => {
      const token = await tokenOfA();
      // Dois ambientes ativos com o mesmo nome no pipeline.
      await seedEnvironment({ name: 'lyra', slug: 'lyra', pipelineEnvironment: 'hml' });
      await seedEnvironment({ name: 'vega', slug: 'vega', pipelineEnvironment: 'HML' });
      // Um arquivado não conta.
      await seedEnvironment({ name: 'hydra', slug: 'hydra', archivedAt: new Date() });
      // `_` não é curinga.
      await seedService('a_i', 1);
      await seedService('abi', 2);

      expect(
        deployNoticeResultSchema.parse(
          (await notify(token, { ...NOTICE, environment: 'hml' })).body,
        ).environmentMatched,
      ).toBe(false);
      expect(
        deployNoticeResultSchema.parse(
          (await notify(token, { ...NOTICE, environment: 'hydra' })).body,
        ).environmentMatched,
      ).toBe(false);
      const exact = deployNoticeResultSchema.parse(
        (await notify(token, { ...NOTICE, service: 'a_i' })).body,
      );
      expect(exact.serviceMatched).toBe(true);
      expect((await observations()).at(-1)?.serviceId).not.toBeNull();
      const wildcard = deployNoticeResultSchema.parse(
        (await notify(token, { ...NOTICE, service: 'a%' })).body,
      );
      expect(wildcard.serviceMatched).toBe(false);
    });

    it('serviço de outro projeto da mesma equipe não casa', async () => {
      const token = await tokenOfA();
      const other = await prisma.project.create({
        data: { teamId: teams.a.team.id, name: 'Outro', slug: 'outro' },
      });
      await prisma.service.create({
        data: { projectId: other.id, name: 'api', baseBranch: 'main', order: 1 },
      });
      const res = await notify(token);
      expect(deployNoticeResultSchema.parse(res.body).serviceMatched).toBe(false);
    });

    it('a mesma chamada repetida vale uma observação só', async () => {
      const token = await tokenOfA();
      const body = { ...NOTICE, commit: 'abc1234', deployedAt: '2026-12-06T10:30:00Z' };
      const first = deployNoticeResultSchema.parse((await notify(token, body)).body);
      const second = await notify(token, body);
      expect(second.status).toBe(202);
      expect(deployNoticeResultSchema.parse(second.body).id).toBe(first.id);
      expect(await observations()).toHaveLength(1);

      // Outra branch, outro commit ou outra hora é outro aviso.
      await notify(token, { ...body, branch: 'main' });
      await notify(token, { ...body, commit: 'abc1235' });
      await notify(token, { ...body, deployedAt: '2026-12-06T10:31:00Z' });
      expect(await observations()).toHaveLength(4);
    });

    it('sem hora enviada, repetir no mesmo minuto não duplica', async () => {
      const token = await tokenOfA();
      await Promise.all([notify(token), notify(token)]);
      const rows = await observations();
      // No pior caso a virada do minuto separa as duas; nunca mais que isso.
      expect(rows.length).toBeLessThanOrEqual(2);
      expect(rows.length).toBeGreaterThanOrEqual(1);
    });

    it('guarda no máximo os avisos mais recentes do projeto, sem apagar as leituras', async () => {
      const token = await tokenOfA();
      const { project, team } = teams.a;
      const base = Date.now() - 10_000_000;
      // Uma leitura da plataforma, mais antiga que todos os avisos: a poda é por fonte.
      await prisma.deployObservation.create({
        data: {
          teamId: team.id,
          projectId: project.id,
          environmentName: 'lyra',
          serviceName: 'api',
          branch: 'lida',
          deployedAt: new Date(base - 1),
          receivedAt: new Date(base - 1),
          source: 'code',
          dedupeKey: 'seed-code',
        },
      });
      await prisma.deployObservation.createMany({
        data: Array.from({ length: OBSERVATIONS_PER_SOURCE }, (_, i) => ({
          teamId: team.id,
          projectId: project.id,
          environmentName: 'lyra',
          serviceName: 'api',
          branch: `antiga-${i}`,
          deployedAt: new Date(base + i),
          receivedAt: new Date(base + i),
          dedupeKey: `seed-${i}`,
        })),
      });
      expect((await notify(token)).status).toBe(202);
      const rows = await observations();
      const notices = rows.filter((row) => row.source === 'pipeline');
      expect(notices).toHaveLength(OBSERVATIONS_PER_SOURCE);
      // Saiu a mais antiga e ficou a nova.
      expect(notices.map((row) => row.branch)).not.toContain('antiga-0');
      expect(notices.map((row) => row.branch)).toContain(NOTICE.branch);
      // A leitura, mais antiga que todos, continua: outra fonte.
      expect(rows.map((row) => row.branch)).toContain('lida');
    });

    it('a observação de um projeto nunca cai em outro', async () => {
      const token = await tokenOfA();
      await notify(token);
      expect(await observations(teams.b.project.id)).toHaveLength(0);
      expect(await prisma.deployObservation.count({ where: { teamId: teams.b.team.id } })).toBe(0);
    });

    it('duas equipes com o mesmo ambiente e serviço: cada token avisa só o seu projeto', async () => {
      const tokenA = await tokenOfA();
      const resB = await generate(teams.b.admin, teams.b.project.slug);
      expect(resB.status).toBe(200);
      const tokenB = ingestTokenCreatedSchema.parse(resB.body).token;
      secrets.push(tokenB);

      // Os mesmos nomes nas duas equipes: se a busca do ambiente ou do serviço escapasse do
      // projeto do token, o aviso casaria com o cadastro da outra.
      const envA = await seedEnvironment();
      await seedService('api', 1);
      const envB = await prisma.environment.create({
        data: { projectId: teams.b.project.id, name: 'lyra', slug: 'lyra', type: 'internal' },
      });
      const serviceB = await prisma.service.create({
        data: { projectId: teams.b.project.id, name: 'api', baseBranch: 'main', order: 1 },
      });

      const res = await notify(tokenB, { ...NOTICE, commit: 'b2b2b2b2' });
      expect(res.status).toBe(202);
      expect(deployNoticeResultSchema.parse(res.body)).toMatchObject({
        environmentMatched: true,
        serviceMatched: true,
      });

      const [row] = await observations(teams.b.project.id);
      expect(row).toMatchObject({
        teamId: teams.b.team.id,
        environmentId: envB.id,
        serviceId: serviceB.id,
      });
      // Nada do projeto A: nem observação, nem evento, nem ligação, nem versão nova.
      expect(await observations(teams.a.project.id)).toHaveLength(0);
      expect(await prisma.environmentService.count({ where: { environmentId: envA.id } })).toBe(0);
      expect(await prisma.event.count({ where: { projectId: teams.a.project.id } })).toBe(0);

      // E o contrário: o token de A só mexe em A, mesmo com B já preenchida.
      const resA = await notify(tokenA, { ...NOTICE, commit: 'a1a1a1a1' });
      expect(resA.status).toBe(202);
      expect(await observations(teams.a.project.id)).toHaveLength(1);
      expect(await observations(teams.b.project.id)).toHaveLength(1);
    });

    it('token cuja equipe não é a dona do projeto: 401 e nada gravado', async () => {
      // Um dado inconsistente que o banco aceita (sem chave estrangeira composta): a equipe B
      // aponta para o projeto da equipe A. A API trata como token inválido.
      const { token, hash, prefix } = generateIngestToken();
      await prisma.ingestToken.create({
        data: { teamId: teams.b.team.id, projectId: teams.a.project.id, tokenHash: hash, prefix },
      });
      await seedEnvironment();
      await seedService('api', 1);

      const res = await notify(token);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject(UNAUTHORIZED);
      expect(await prisma.deployObservation.count()).toBe(0);
    });

    it('registra o último uso do token', async () => {
      const token = await tokenOfA();
      const before = await prisma.ingestToken.findFirstOrThrow({
        where: { projectId: teams.a.project.id },
      });
      expect(before.lastUsedAt).toBeNull();
      await notify(token);
      const after = await prisma.ingestToken.findFirstOrThrow({
        where: { projectId: teams.a.project.id },
      });
      expect(after.lastUsedAt).not.toBeNull();
    });

    describe('token que não vale', () => {
      it.each([
        ['ausente', null],
        ['malformado', 'abc'],
        ['de outro tipo', 'sb_secret_abcdefghijklmnopqrstuvwxyz0123456789ABCD'],
        ['no formato certo, mas desconhecido', `envp_${'A'.repeat(43)}`],
      ])('%s: 401 com a mesma resposta, sem gravar nada', async (_name, token) => {
        const res = await notify(token);
        expect(res.status).toBe(401);
        expect(res.body).toEqual(UNAUTHORIZED);
        expect(await prisma.deployObservation.count()).toBe(0);
      });

      it('de um projeto arquivado: 401', async () => {
        const token = await tokenOfA();
        await prisma.project.update({
          where: { id: teams.a.project.id },
          data: { archivedAt: new Date() },
        });
        const res = await notify(token);
        expect(res.status).toBe(401);
        expect(res.body).toEqual(UNAUTHORIZED);
      });

      it('a sessão de uma pessoa não serve de token de ingestão', async () => {
        const session = await auth.signToken({ claims: { sub: teams.a.admin.supabaseId } });
        expect((await notify(session)).status).toBe(401);
      });

      it('o corpo inválido de quem não tem token recebe 401, não conselho de validação', async () => {
        const res = await notify(null, { environment: '' });
        expect(res.status).toBe(401);
        expect(res.body).toEqual(UNAUTHORIZED);
      });
    });

    describe('corpo inválido', () => {
      it.each([
        ['sem ambiente', { ...NOTICE, environment: undefined }, 'environment'],
        ['serviço vazio', { ...NOTICE, service: '  ' }, 'service'],
        ['branch longa', { ...NOTICE, branch: 'a'.repeat(256) }, 'branch'],
        ['commit curto', { ...NOTICE, commit: 'abc' }, 'commit'],
        ['hora sem fuso', { ...NOTICE, deployedAt: '2026-12-06T10:30:00' }, 'deployedAt'],
        ['caractere de controle', { ...NOTICE, service: 'api\u0007' }, 'service'],
      ])('%s: 400 em português, sem gravar', async (_name, body, field) => {
        const token = await tokenOfA();
        const res = await notify(token, body);
        expect(res.status).toBe(400);
        const error = apiErrorSchema.parse(res.body);
        expect(error.code).toBe('VALIDATION');
        expect(Object.keys(error.fields ?? {})).toEqual([field]);
        expect(await prisma.deployObservation.count()).toBe(0);
      });

      it('corpo que não é um objeto: 400', async () => {
        const token = await tokenOfA();
        const res = await request(app.getHttpServer())
          .post('/ingest/deploys')
          .set('Authorization', `Bearer ${token}`)
          .set('Content-Type', 'application/json')
          .send('[1,2]');
        expect(res.status).toBe(400);
        expect(await prisma.deployObservation.count()).toBe(0);
      });

      it('texto hostil é guardado como texto, sem interpretação', async () => {
        const token = await tokenOfA();
        const branch = '<img src=x onerror=alert(1)>';
        expect((await notify(token, { ...NOTICE, branch })).status).toBe(202);
        expect((await recent(teams.a.admin, teams.a.project.slug))[0]?.branch).toBe(branch);
      });
    });
  });

  describe('aplicar o aviso ao ambiente', () => {
    const T1 = '2026-12-06T10:00:00Z';
    const T2 = '2026-12-06T11:00:00Z';
    const T3 = '2026-12-06T12:00:00Z';

    async function setup(row: object | null = null, environment: object = {}) {
      const token = await tokenOfA();
      const env = await seedEnvironment(environment);
      const service = await seedService('api', 1);
      if (row) {
        await prisma.environmentService.create({
          data: { environmentId: env.id, serviceId: service.id, ...row },
        });
      }
      return { token, env, service };
    }
    const rowOf = (environmentId: string, serviceId: string) =>
      prisma.environmentService.findUniqueOrThrow({
        where: { environmentId_serviceId: { environmentId, serviceId } },
      });
    const versionOf = async (id: string) =>
      (await prisma.environment.findUniqueOrThrow({ where: { id } })).version;
    const board = async () => {
      const res = await send(teams.a.member, 'get', `/projects/${teams.a.project.slug}/board`);
      expect(res.status).toBe(200);
      return res.body.environments[0];
    };

    it('serviço vazio recebe branch e data, com a origem do aviso, um evento sem autor e versão nova', async () => {
      // Ambiente em uso: o livre não recebe ticket (história 26).
      const { token, env, service } = await setup(null, { usage: 'in_use' });
      await notify(token, { ...NOTICE, commit: 'abc1234', deployedAt: T2 });

      expect(await rowOf(env.id, service.id)).toMatchObject({
        branch: NOTICE.branch,
        deployedAt: new Date(T2),
        branchOrigin: 'pipeline',
        detectedBranch: NOTICE.branch,
        detectedCommit: 'abc1234',
        detectedOrigin: 'pipeline',
      });
      expect(await versionOf(env.id)).toBe(env.version + 1);
      const events = await prisma.event.findMany();
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        environmentId: env.id,
        actorId: null,
        type: 'edited',
        origin: 'pipeline',
        data: {
          changes: [
            { field: 'branch', service: 'api', from: null, to: NOTICE.branch },
            { field: 'deployedAt', service: 'api', from: null, to: '2026-12-06T11:00:00.000Z' },
            // A branch tem ticket e o ambiente estava sem: o mesmo evento o traz (história 19).
            { field: 'ticketKey', from: null, to: 'ABC-12' },
          ],
        },
      });
      // O board mostra o valor e a fonte.
      expect((await board()).services[0]).toMatchObject({
        branch: NOTICE.branch,
        origin: 'pipeline',
        detected: { branch: NOTICE.branch, origin: 'pipeline' },
      });
    });

    it('valor manual não muda, nem a versão; o board traz o detectado à parte', async () => {
      const { token, env, service } = await setup({
        branch: 'feat/ABC-1',
        deployedAt: new Date(T1),
      });
      await notify(token, { ...NOTICE, deployedAt: T2 });

      expect(await rowOf(env.id, service.id)).toMatchObject({
        branch: 'feat/ABC-1',
        branchOrigin: 'manual',
        detectedBranch: NOTICE.branch,
      });
      expect(await versionOf(env.id)).toBe(env.version);
      expect(await prisma.event.count()).toBe(0);
      expect((await board()).services[0]).toMatchObject({
        branch: 'feat/ABC-1',
        origin: 'manual',
        detected: {
          branch: NOTICE.branch,
          deployedAt: '2026-12-06T11:00:00.000Z',
          origin: 'pipeline',
        },
      });
    });

    it('deploy da mesma branch que a digitada volta ao automático', async () => {
      const { token, env, service } = await setup({
        branch: NOTICE.branch,
        deployedAt: new Date(T1),
      });
      await notify(token, { ...NOTICE, deployedAt: T2 });
      expect(await rowOf(env.id, service.id)).toMatchObject({
        branchOrigin: 'pipeline',
        deployedAt: new Date(T2),
      });
      // Daí em diante, cada deploy muda o visível.
      await notify(token, { ...NOTICE, branch: 'feat/ABC-13', deployedAt: T3 });
      expect((await rowOf(env.id, service.id)).branch).toBe('feat/ABC-13');
    });

    it('editar à mão depois do automático passa a manual e mantém o detectado', async () => {
      const { token, env, service } = await setup();
      await notify(token, { ...NOTICE, deployedAt: T2 });
      const { version } = (await board()) as { version: number };
      const edited = await send(
        teams.a.member,
        'patch',
        `/projects/${teams.a.project.slug}/environments/lyra/details`,
        {
          version,
          usage: 'free',
          ticket: { key: null, title: null, status: null },
          devName: null,
          qaName: null,
          services: [{ serviceId: service.id, branch: 'feat/ABC-1', deployedAt: T2 }],
        },
      );
      expect(edited.status).toBe(200);
      expect(await rowOf(env.id, service.id)).toMatchObject({
        branch: 'feat/ABC-1',
        branchOrigin: 'manual',
        detectedBranch: NOTICE.branch,
      });
      // O próximo deploy não passa por cima.
      await notify(token, { ...NOTICE, branch: 'feat/ABC-13', deployedAt: T3 });
      expect((await rowOf(env.id, service.id)).branch).toBe('feat/ABC-1');
    });

    it('aviso mais antigo que o aplicado não volta o ambiente no tempo', async () => {
      const { token, env, service } = await setup();
      await notify(token, { ...NOTICE, deployedAt: T3 });
      await notify(token, { ...NOTICE, branch: 'feat/velha', deployedAt: T1 });
      expect((await rowOf(env.id, service.id)).branch).toBe(NOTICE.branch);
      expect(await prisma.event.count()).toBe(1);
    });

    it('ambiente arquivado ou serviço sem correspondência: guarda o aviso, não aplica', async () => {
      const token = await tokenOfA();
      const env = await seedEnvironment({ archivedAt: new Date() });
      await seedService('api', 1);
      await notify(token);
      await notify(token, { ...NOTICE, service: 'desconhecido' });
      expect(await observations()).toHaveLength(2);
      expect(await prisma.environmentService.count({ where: { environmentId: env.id } })).toBe(0);
      expect(await prisma.event.count()).toBe(0);
    });

    it('o mesmo aviso repetido em outra hora (mesmo commit) é um redeploy: deploy novo, evento e versão', async () => {
      const { token, env, service } = await setup();
      const body = { ...NOTICE, commit: 'abc1234' };
      await notify(token, { ...body, deployedAt: T2 });
      const version = await versionOf(env.id);
      await notify(token, { ...body, deployedAt: T3 });
      expect(await observations()).toHaveLength(2);
      expect(await prisma.event.count()).toBe(2);
      expect(await versionOf(env.id)).toBe(version + 1);
      expect(await rowOf(env.id, service.id)).toMatchObject({
        deployedAt: new Date(T3),
        detectedDeployedAt: new Date(T3),
      });
    });

    // Chore 07: um deploy posterior é deploy novo, mesmo na mesma branch e no mesmo commit.
    describe('redeploy da mesma branch e commit', () => {
      const LONG_AGO = new Date('2026-12-01T00:00:00Z');
      const body = { ...NOTICE, commit: 'abc1234' };
      const envOf = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });
      const lastEvent = async () =>
        (await prisma.event.findMany({ orderBy: { occurredAt: 'desc' }, take: 1 }))[0]!;
      const noTicket = { ticketKey: null, ticketTitle: null, ticketStatus: null };

      // O primeiro deploy deixa o ambiente "em uso", com o ticket da branch e o detectado guardado.
      async function deployedOnce() {
        const token = await tokenOfA();
        const env = await seedEnvironment({ usageSince: LONG_AGO });
        const service = await seedService('api', 1);
        await notify(token, { ...body, deployedAt: T2 });
        expect(await envOf(env.id)).toMatchObject({ usage: 'in_use', ticketKey: 'ABC-12' });
        const events = await prisma.event.count();
        return { token, env, service, events };
      }
      // "Liberar": o ambiente volta a livre e perde o ticket; as branches dos serviços ficam.
      const release = (id: string) =>
        prisma.environment.update({
          where: { id },
          data: { usage: 'free', usageSince: new Date(T2), usageOrigin: 'manual', ...noTicket },
        });

      it('depois de liberar o ambiente: branch e data novas, evento, versão, "em uso" e ticket', async () => {
        const { token, env, service, events } = await deployedOnce();
        await release(env.id);
        const version = await versionOf(env.id);

        await notify(token, { ...body, deployedAt: T3 });

        expect(await envOf(env.id)).toMatchObject({
          usage: 'in_use',
          usageOrigin: 'pipeline',
          usageSince: new Date(T3),
          ticketKey: 'ABC-12',
          version: version + 1,
        });
        expect(await rowOf(env.id, service.id)).toMatchObject({
          branch: NOTICE.branch,
          deployedAt: new Date(T3),
          detectedDeployedAt: new Date(T3),
        });
        expect(await prisma.event.count()).toBe(events + 1);
        expect((await lastEvent()).data).toMatchObject({
          changes: [
            {
              field: 'deployedAt',
              service: 'api',
              from: T2.replace('Z', '.000Z'),
              to: T3.replace('Z', '.000Z'),
            },
            { field: 'usage', from: 'free', to: 'in_use' },
            { field: 'ticketKey', from: null, to: 'ABC-12' },
          ],
        });
      });

      it('com a branch apagada à mão no serviço: a branch volta, o ambiente fica "em uso" e o ticket vem', async () => {
        const { token, env, service, events } = await deployedOnce();
        await release(env.id);
        // O detectado fica guardado: a edição manual só apaga o visível.
        await prisma.environmentService.update({
          where: { environmentId_serviceId: { environmentId: env.id, serviceId: service.id } },
          data: { branch: null, deployedAt: null, branchOrigin: 'manual' },
        });
        const version = await versionOf(env.id);

        await notify(token, { ...body, deployedAt: T3 });

        expect(await rowOf(env.id, service.id)).toMatchObject({
          branch: NOTICE.branch,
          deployedAt: new Date(T3),
          branchOrigin: 'pipeline',
        });
        expect(await envOf(env.id)).toMatchObject({
          usage: 'in_use',
          ticketKey: 'ABC-12',
          version: version + 1,
        });
        expect(await prisma.event.count()).toBe(events + 1);
        expect((await lastEvent()).data).toMatchObject({
          changes: expect.arrayContaining([
            { field: 'branch', service: 'api', from: null, to: NOTICE.branch },
            { field: 'ticketKey', from: null, to: 'ABC-12' },
          ]),
        });
      });

      it('com o ticket apagado à mão e as branches mantidas: só a data muda e o ticket volta, no evento do deploy', async () => {
        const { token, env, service, events } = await deployedOnce();
        await prisma.environment.update({ where: { id: env.id }, data: noTicket });
        const version = await versionOf(env.id);

        await notify(token, { ...body, deployedAt: T3 });

        expect(await rowOf(env.id, service.id)).toMatchObject({ deployedAt: new Date(T3) });
        expect(await envOf(env.id)).toMatchObject({
          usage: 'in_use',
          ticketKey: 'ABC-12',
          ticketOrigin: 'pipeline',
          version: version + 1,
        });
        expect(await prisma.event.count()).toBe(events + 1);
        const { changes } = (await lastEvent()).data as { changes: { field: string }[] };
        expect(changes.map((change) => change.field)).toEqual(['deployedAt', 'ticketKey']);
      });

      it('com a branch digitada diferente (só o detectado muda): nada visível muda e o ticket não é preenchido', async () => {
        const { token, env, service, events } = await deployedOnce();
        // O serviço passa a manual com outra branch; o ambiente já estava em uso, sem ticket.
        await prisma.environmentService.update({
          where: { environmentId_serviceId: { environmentId: env.id, serviceId: service.id } },
          data: { branch: 'feat/ABC-99-outra', deployedAt: new Date(T1), branchOrigin: 'manual' },
        });
        await prisma.environment.update({ where: { id: env.id }, data: noTicket });
        const version = await versionOf(env.id);

        await notify(token, { ...body, deployedAt: T3 });

        expect(await rowOf(env.id, service.id)).toMatchObject({
          branch: 'feat/ABC-99-outra',
          deployedAt: new Date(T1),
          detectedDeployedAt: new Date(T3),
        });
        expect(await envOf(env.id)).toMatchObject({ ...noTicket, version });
        expect(await prisma.event.count()).toBe(events);
      });

      it('ambiente liberado: o redeploy da base em outro serviço (só a data) não traz o ticket de volta', async () => {
        const { token, env } = await deployedOnce();
        await release(env.id);
        const web = await seedService('web', 2);
        await prisma.environmentService.create({
          data: {
            environmentId: env.id,
            serviceId: web.id,
            branch: 'main',
            deployedAt: new Date(T1),
            branchOrigin: 'pipeline',
          },
        });

        await notify(token, {
          ...NOTICE,
          service: 'web',
          branch: 'main',
          commit: 'def5678',
          deployedAt: T3,
        });

        expect(
          await prisma.environmentService.findFirstOrThrow({ where: { serviceId: web.id } }),
        ).toMatchObject({ deployedAt: new Date(T3) });
        expect(await envOf(env.id)).toMatchObject({ usage: 'free', ...noTicket });
      });

      it('redeploy da base não marca o ambiente livre "em uso"; o de feature marca (chore 12)', async () => {
        const token = await tokenOfA();
        const env = await seedEnvironment({ usageSince: LONG_AGO });
        const service = await seedService('api', 1);
        const base = { ...body, branch: 'main' };
        await notify(token, { ...base, deployedAt: T1 });
        await notify(token, { ...base, deployedAt: T2 });

        // O segundo deploy da base mudou a data (deploy novo), mas o ambiente segue livre.
        expect(await rowOf(env.id, service.id)).toMatchObject({
          branch: 'main',
          deployedAt: new Date(T2),
        });
        expect(await envOf(env.id)).toMatchObject({ usage: 'free', ...noTicket });
        expect(await prisma.event.count()).toBe(2);

        await notify(token, { ...body, deployedAt: T3 });
        await prisma.environment.update({
          where: { id: env.id },
          data: { usage: 'free', usageSince: new Date(T3), usageOrigin: 'manual' },
        });
        await notify(token, { ...body, deployedAt: '2026-12-06T13:00:00Z' });
        expect(await envOf(env.id)).toMatchObject({ usage: 'in_use', usageOrigin: 'pipeline' });
      });
    });

    it('o estado do ambiente sobrevive à poda das observações', async () => {
      const { token, env, service } = await setup();
      await notify(token, { ...NOTICE, deployedAt: T2 });
      const before = await rowOf(env.id, service.id);
      await prisma.deployObservation.deleteMany();
      expect(await rowOf(env.id, service.id)).toEqual(before);
    });

    it('bloqueado continua bloqueado; só a branch muda', async () => {
      const { token, env } = await setup();
      await prisma.block.create({
        data: {
          environmentId: env.id,
          userId: teams.a.member.id,
          reason: 'infra',
          description: 'Troca do banco.',
        },
      });
      await notify(token, { ...NOTICE, deployedAt: T2 });
      const after = await board();
      expect(after).toMatchObject({ status: 'bloqueado', usage: 'free' });
      expect(after.services[0].branch).toBe(NOTICE.branch);
    });

    it('reserva, bloqueio e uso não mudam', async () => {
      const { token, env } = await setup();
      await prisma.environment.update({ where: { id: env.id }, data: { usage: 'in_use' } });
      await prisma.reservation.create({
        data: { environmentId: env.id, userId: teams.a.member.id, expiresAt: null },
      });
      await notify(token, { ...NOTICE, deployedAt: T2 });
      const after = await board();
      expect(after).toMatchObject({ status: 'reservado', usage: 'in_use' });
      expect(after.services[0].branch).toBe(NOTICE.branch);
    });

    describe('status automático (história 12)', () => {
      const LONG_AGO = new Date('2026-12-01T00:00:00Z');
      const envOf = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });

      async function freeSetup(extra: object = {}) {
        const token = await tokenOfA();
        const env = await seedEnvironment({ usageSince: LONG_AGO, ...extra });
        await seedService('api', 1);
        return { token, env };
      }

      it('deploy novo num ambiente livre passa a "em uso", com a origem do aviso e o evento', async () => {
        const { token, env } = await freeSetup();

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({
          usage: 'in_use',
          usageOrigin: 'pipeline',
          usageSince: new Date(T2),
          // Uma só subida de versão para tudo o que o deploy mudou.
          version: env.version + 1,
        });
        const events = await prisma.event.findMany();
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ type: 'edited', origin: 'pipeline', actorId: null });
        expect(events[0]!.data).toMatchObject({
          changes: expect.arrayContaining([{ field: 'usage', from: 'free', to: 'in_use' }]),
        });
      });

      it('deploy de antes de o ambiente ficar livre não o marca (um deploy antigo relido)', async () => {
        const { token, env } = await freeSetup({ usageSince: new Date(T3) });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free', usageOrigin: 'manual' });
      });

      it('reservado e bloqueado: só branches e datas mudam, o uso fica', async () => {
        const reserved = await freeSetup();
        await prisma.reservation.create({
          data: { environmentId: reserved.env.id, userId: teams.a.member.id, expiresAt: null },
        });
        await notify(reserved.token, { ...NOTICE, deployedAt: T2 });
        expect(await envOf(reserved.env.id)).toMatchObject({ usage: 'free' });
        expect((await board()).services[0].branch).toBe(NOTICE.branch);
      });

      it('bloqueado também não é marcado', async () => {
        const { token, env } = await freeSetup();
        await prisma.block.create({
          data: {
            environmentId: env.id,
            userId: teams.a.member.id,
            reason: 'infra',
            description: 'Troca do banco.',
          },
        });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await envOf(env.id)).toMatchObject({ usage: 'free' });
      });

      it('"em uso" manual permanece como está: origem e data não mudam', async () => {
        const { token, env } = await freeSetup({ usage: 'in_use' });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({
          usage: 'in_use',
          usageOrigin: 'manual',
          usageSince: LONG_AGO,
        });
        const [event] = await prisma.event.findMany();
        expect(JSON.stringify(event!.data)).not.toContain('"usage"');
      });

      it('o mesmo deploy repetido não marca de novo um ambiente liberado depois', async () => {
        const { token, env } = await freeSetup();
        await notify(token, { ...NOTICE, commit: 'abc1234', deployedAt: T2 });
        // Alguém libera: o ambiente volta a livre, desde agora.
        await prisma.environment.update({
          where: { id: env.id },
          data: { usage: 'free', usageSince: new Date(T3), usageOrigin: 'manual' },
        });

        await notify(token, { ...NOTICE, commit: 'abc1234', deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free' });
      });

      it('deploy da branch base num ambiente livre: branch e data mudam, o ambiente continua livre', async () => {
        const { token, env } = await freeSetup();

        await notify(token, { ...NOTICE, branch: 'main', deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free', usageOrigin: 'manual' });
        expect((await board()).services[0]).toMatchObject({ branch: 'main' });
        const [event] = await prisma.event.findMany();
        expect(event!.data).toMatchObject({
          changes: expect.arrayContaining([
            { service: 'api', field: 'branch', from: null, to: 'main' },
          ]),
        });
        expect(event!.data).toMatchObject({
          changes: expect.not.arrayContaining([expect.objectContaining({ field: 'usage' })]),
        });
      });

      it('deploy da base não marca um ambiente cujo outro serviço ainda está numa branch de feature (sobra do uso anterior)', async () => {
        const { token, env } = await freeSetup();
        const web = await seedService('web', 2);
        // O "Liberar" preserva as branches: o ambiente está livre, mas o web segue na feature.
        await prisma.environmentService.create({
          data: {
            environmentId: env.id,
            serviceId: web.id,
            branch: 'feat/ABC-1-antiga',
            deployedAt: new Date(T1),
          },
        });

        await notify(token, { ...NOTICE, branch: 'main', deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free', usageOrigin: 'manual' });
      });

      it('branch digitada à mão: o deploy só vira detectado, mas o ambiente livre passa a "em uso"', async () => {
        const token = await tokenOfA();
        const env = await seedEnvironment({ usageSince: LONG_AGO });
        const service = await seedService('api', 1);
        await prisma.environmentService.create({
          data: {
            environmentId: env.id,
            serviceId: service.id,
            branch: 'feat/manual',
            deployedAt: new Date(T1),
            branchOrigin: 'manual',
          },
        });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'in_use', usageOrigin: 'pipeline' });
        const events = await prisma.event.findMany();
        expect(events).toHaveLength(1);
        expect(events[0]!.data).toEqual({
          changes: [{ field: 'usage', from: 'free', to: 'in_use' }],
        });
      });
    });

    describe('automações do projeto (história 26)', () => {
      const LONG_AGO = new Date('2026-12-01T00:00:00Z');
      const envOf = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });
      const turnOff = (option: object, projectId = teams.a.project.id) =>
        prisma.project.update({ where: { id: projectId }, data: option });

      async function seeded(extra: object = {}) {
        const token = await tokenOfA();
        const env = await seedEnvironment({ usageSince: LONG_AGO, ...extra });
        const service = await seedService('api', 1);
        return { token, env, service };
      }

      it('deploy não marca "em uso" com a opção desligada: branch e data mudam, e o ticket não vem', async () => {
        const { token, env, service } = await seeded();
        await turnOff({ autoMarkInUse: false });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await rowOf(env.id, service.id)).toMatchObject({ branch: NOTICE.branch });
        expect(await envOf(env.id)).toMatchObject({
          usage: 'free',
          usageSince: LONG_AGO,
          // Livre não recebe ticket, mesmo com "ticket pela branch" ligado.
          ticketKey: null,
        });
        const [event] = await prisma.event.findMany();
        expect(JSON.stringify(event!.data)).not.toContain('"usage"');
        expect(JSON.stringify(event!.data)).not.toContain('ticketKey');
      });

      it('ticket pela branch desligado: o ambiente entra em uso sem ticket e a consulta não é pedida', async () => {
        const { token, env, service } = await seeded();
        const tried = new Date(T1);
        // Uma conexão que a API sabe ler: com o ticket ligado, ela zeraria `ticketsTriedAt`.
        const tracker = await prisma.connection.create({
          data: {
            teamId: teams.a.team.id,
            kind: 'tracker',
            provider: app.get(ProviderRegistry).readableTrackerProviderIds()[0]!,
            name: 'Tarefas',
            credentialCipher: 'x',
          },
        });
        await turnOff({
          autoFillTicket: false,
          trackerConnectionId: tracker.id,
          ticketsTriedAt: tried,
        });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await rowOf(env.id, service.id)).toMatchObject({ branch: NOTICE.branch });
        expect(await envOf(env.id)).toMatchObject({ usage: 'in_use', ticketKey: null });
        const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
        expect(project.ticketsTriedAt).toEqual(tried);
      });

      it('deploy antigo relido num ambiente livre não preenche o ticket', async () => {
        const { token, env } = await seeded({ usageSince: new Date(T3) });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free', ticketKey: null });
      });

      it('livre por baixo de um bloqueio não está livre: recebe o ticket', async () => {
        const { token, env } = await seeded();
        await prisma.block.create({
          data: {
            environmentId: env.id,
            userId: teams.a.member.id,
            reason: 'infra',
            description: 'Troca do banco.',
          },
        });

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'free', ticketKey: 'ABC-12' });
      });

      it('as opções de um projeto não valem para o de outra equipe', async () => {
        const { token, env } = await seeded();
        await turnOff({ autoMarkInUse: false, autoFillTicket: false }, teams.b.project.id);

        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await envOf(env.id)).toMatchObject({ usage: 'in_use', ticketKey: 'ABC-12' });
      });
    });

    describe('ticket pela branch deployada (história 19)', () => {
      // O livre não recebe ticket (história 26): estes testes partem de um ambiente em uso.
      const used = (row: object | null = null) => setup(row, { usage: 'in_use' });
      const ticketOf = (id: string) =>
        prisma.environment.findUniqueOrThrow({
          where: { id },
          select: { ticketKey: true, ticketTitle: true, ticketStatus: true, ticketOrigin: true },
        });

      it('ambiente sem ticket recebe o da branch, com a origem do aviso; o board o mostra', async () => {
        const { token, env } = await used();
        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await ticketOf(env.id)).toEqual({
          ticketKey: 'ABC-12',
          ticketTitle: null,
          ticketStatus: null,
          ticketOrigin: 'pipeline',
        });
        expect(await board()).toMatchObject({
          ticket: { key: 'ABC-12', title: null, status: null, origin: 'pipeline' },
          ticketNotice: null,
        });
      });

      it('nunca troca o ticket que já existe, nem o que um deploy preencheu; o board avisa', async () => {
        const { token, env } = await used();
        await prisma.environment.update({
          where: { id: env.id },
          data: { ticketKey: 'ABC-1', ticketTitle: 'Frete grátis' },
        });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({
          ticketKey: 'ABC-1',
          ticketOrigin: 'manual',
        });
        expect((await board()).ticketNotice).toEqual({
          kind: 'other',
          tickets: [{ key: 'ABC-12', services: ['api'] }],
        });
        // O evento traz só a branch e a data.
        const [event] = await prisma.event.findMany();
        expect(JSON.stringify(event!.data)).not.toContain('ticketKey');

        // Ticket que veio de um deploy anterior também fica.
        await prisma.environment.update({
          where: { id: env.id },
          data: { ticketKey: 'ABC-12', ticketTitle: null, ticketOrigin: 'pipeline' },
        });
        await notify(token, { ...NOTICE, branch: 'feat/ABC-13', deployedAt: T3 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: 'ABC-12' });
      });

      it('status digitado sozinho também é ticket: o deploy não o apaga', async () => {
        const { token, env } = await used();
        await prisma.environment.update({
          where: { id: env.id },
          data: { ticketStatus: 'Em teste' },
        });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: null, ticketStatus: 'Em teste' });
      });

      it('ticket apagado na edição leva o status, e o redeploy da mesma branch o preenche', async () => {
        const { token, env } = await used({ branch: NOTICE.branch, deployedAt: new Date(T1) });
        const { version } = await prisma.environment.update({
          where: { id: env.id },
          data: { ticketKey: 'ABC-12', ticketStatus: 'Em teste', ticketOrigin: 'tracker' },
        });
        const service = await prisma.service.findFirstOrThrow({ where: { name: 'api' } });
        // Como o modal envia depois de "Digitar à mão" e de apagar a chave: o status vai junto.
        const edit = await send(
          teams.a.member,
          'patch',
          `/projects/${teams.a.project.slug}/environments/lyra/details`,
          {
            version,
            usage: 'in_use',
            ticket: { key: null, title: null, status: 'Em teste' },
            devName: null,
            qaName: null,
            services: [{ serviceId: service.id, branch: NOTICE.branch, deployedAt: T1 }],
          },
        );
        expect(edit.status).toBe(200);
        expect(edit.body.ticket).toBeNull();

        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: 'ABC-12', ticketStatus: null });
      });

      it('serviços em tickets diferentes: não preenche e o board mostra os tickets', async () => {
        const { token, env } = await used();
        const web = await seedService('web', 0);
        await prisma.environmentService.create({
          data: { environmentId: env.id, serviceId: web.id, branch: 'feat/ABC-13' },
        });
        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: null });
        expect((await board()).ticketNotice).toEqual({
          kind: 'several',
          tickets: [
            { key: 'ABC-13', services: ['web'] },
            { key: 'ABC-12', services: ['api'] },
          ],
        });
      });

      it('serviço na própria base não conta; branch sem ticket não preenche', async () => {
        const { token, env } = await used();
        const web = await seedService('web', 0);
        await prisma.environmentService.create({
          data: { environmentId: env.id, serviceId: web.id, branch: 'main' },
        });
        await notify(token, { ...NOTICE, branch: 'feat/sem-ticket', deployedAt: T1 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: null });

        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: 'ABC-12' });
      });

      it('deploy que não muda a branch visível (manual protegido) não preenche', async () => {
        const { token, env } = await used({ branch: 'feat/sem-ticket', deployedAt: new Date(T1) });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: null });
      });

      it('com o padrão do projeto: o mesmo texto que a consistência usa', async () => {
        await prisma.project.update({
          where: { id: teams.a.project.id },
          data: { ticketRegex: String.raw`FRETE_\d+` },
        });
        const { token, env } = await used();
        await notify(token, { ...NOTICE, branch: 'feat/ABC-12-frete_7', deployedAt: T2 });
        expect(await ticketOf(env.id)).toMatchObject({ ticketKey: 'FRETE_7' });
      });

      it('reservado não recebe o ticket (história 25); o ambiente de outra equipe também não', async () => {
        const { token, env } = await used();
        await prisma.reservation.create({
          data: { environmentId: env.id, userId: teams.a.member.id, expiresAt: null },
        });
        const other = await seedEnvironment({ projectId: teams.b.project.id });
        await notify(token, { ...NOTICE, deployedAt: T2 });

        expect(await board()).toMatchObject({
          status: 'reservado',
          usage: 'in_use',
          ticket: null,
        });
        expect(await ticketOf(other.id)).toMatchObject({ ticketKey: null });
      });
    });

    describe('Restaurar', () => {
      const restore = (person: Person, envSlug: string, serviceId: string, body: object) =>
        send(
          person,
          'post',
          `/projects/${teams.a.project.slug}/environments/${envSlug}/services/${serviceId}/restore`,
          body,
        );

      it('volta ao detectado, passa a origem para a fonte e grava o evento com o autor', async () => {
        const { token, env, service } = await setup({
          branch: 'feat/ABC-1',
          deployedAt: new Date(T1),
        });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        const { version } = (await board()) as { version: number };

        const res = await restore(teams.a.member, 'lyra', service.id, { version });
        expect(res.status).toBe(200);
        expect(res.body.services[0]).toMatchObject({ branch: NOTICE.branch, origin: 'pipeline' });
        expect(res.body.version).toBe(version + 1);
        expect(await rowOf(env.id, service.id)).toMatchObject({ branchOrigin: 'pipeline' });
        const [event] = await prisma.event.findMany();
        expect(event).toMatchObject({
          actorId: teams.a.member.id,
          type: 'edited',
          origin: 'manual',
          data: {
            changes: [
              { field: 'branch', service: 'api', from: 'feat/ABC-1', to: NOTICE.branch },
              {
                field: 'deployedAt',
                service: 'api',
                from: '2026-12-06T10:00:00.000Z',
                to: '2026-12-06T11:00:00.000Z',
              },
            ],
          },
        });
        // Já no automático: restaurar de novo não tem o que fazer.
        const again = await restore(teams.a.member, 'lyra', service.id, { version: version + 1 });
        expect(again.status).toBe(409);
      });

      it('versão velha e serviço sem detectado: 409 sem mudar nada', async () => {
        const { token, env, service } = await setup({ branch: 'feat/ABC-1' });
        const old = (await board()).version as number;
        expect((await restore(teams.a.member, 'lyra', service.id, { version: old })).status).toBe(
          409,
        );
        await notify(token, { ...NOTICE, deployedAt: T2 });
        await prisma.environment.update({
          where: { id: env.id },
          data: { version: { increment: 1 } },
        });
        const res = await restore(teams.a.member, 'lyra', service.id, { version: old });
        expect(res.status).toBe(409);
        expect(apiErrorSchema.parse(res.body).code).toBe('STATE_CHANGED');
        expect((await rowOf(env.id, service.id)).branch).toBe('feat/ABC-1');
      });

      it('outra equipe não alcança; serviço de fora e id inválido não existem; corpo inválido', async () => {
        const { token, service } = await setup({ branch: 'feat/ABC-1' });
        await notify(token, { ...NOTICE, deployedAt: T2 });
        const { version } = (await board()) as { version: number };
        const other = await send(
          teams.b.admin,
          'post',
          `/projects/${teams.a.project.slug}/environments/lyra/services/${service.id}/restore`,
          { version },
        );
        expect(other.status).toBe(404);
        const foreign = await prisma.service.create({
          data: { projectId: teams.b.project.id, name: 'api', baseBranch: 'main', order: 0 },
        });
        expect((await restore(teams.a.member, 'lyra', foreign.id, { version })).status).toBe(404);
        expect((await restore(teams.a.member, 'lyra', 'nao-e-uuid', { version })).status).toBe(404);
        expect((await restore(teams.a.member, 'lyra', service.id, {})).status).toBe(400);
      });
    });
  });

  describe('banco', () => {
    it('as tabelas novas têm RLS ligado e nenhuma política', async () => {
      const rows = await prisma.$queryRaw<{ relname: string; relrowsecurity: boolean }[]>`
        SELECT relname::text, relrowsecurity FROM pg_class
        WHERE relname IN ('ingest_tokens', 'deploy_observations') ORDER BY relname
      `;
      expect(rows).toEqual([
        { relname: 'deploy_observations', relrowsecurity: true },
        { relname: 'ingest_tokens', relrowsecurity: true },
      ]);
      const policies = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM pg_policies WHERE tablename IN ('ingest_tokens', 'deploy_observations')
      `;
      expect(Number(policies[0]?.n)).toBe(0);
    });
  });
});
