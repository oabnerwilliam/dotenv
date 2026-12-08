import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient, type Method } from './support/api-client';
import { createTestAuth } from './support/auth';
import { raceUnderProjectLock } from './support/hold-team-lock';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

// Toda escrita em serviços e ambientes passa pela trava do projeto. Uma rota que deixe de pedi-la
// não para enquanto a linha está presa, e o teste dela falha.
describe('toda escrita das configurações espera a trava do projeto', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Awaited<ReturnType<typeof createTwoTeams>>;
  let serviceId: string;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) => builder.overrideProvider(JWKS).useValue(auth.jwks));
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    const projectId = teams.a.project.id;
    ({ id: serviceId } = await prisma.service.create({
      data: { projectId, name: 'ui', baseBranch: 'main', order: 0 },
    }));
    await prisma.environment.create({
      data: { projectId, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const service = {
    name: 'server',
    repositoryExternalId: null,
    repositoryUrl: null,
    baseBranch: 'main',
  };
  const environment = { name: 'Vega', type: 'internal', pipelineEnvironment: null };

  const writes: [string, Method, () => string, () => object | undefined, number][] = [
    ['criar serviço', 'post', () => 'services', () => service, 201],
    ['editar serviço', 'patch', () => `services/${serviceId}`, () => ({ ...service, version: 0 }), 200],
    ['ordenar serviços', 'put', () => 'services/order', () => ({ ids: [serviceId] }), 200],
    ['remover serviço', 'delete', () => `services/${serviceId}`, () => undefined, 200],
    ['criar ambiente', 'post', () => 'environments', () => environment, 201],
    ['editar ambiente', 'patch', () => 'environments/atlas', () => ({ ...environment, version: 0 }), 200],
    ['arquivar ambiente', 'post', () => 'environments/atlas/archive', () => undefined, 200],
  ];

  it.each(writes)('%s', async (_name, method, path, body, status) => {
    const [response] = await raceUnderProjectLock(teams.a.project.id, [
      () => send(teams.a.member, method, `/projects/${teams.a.project.slug}/${path()}`, body()),
    ]);

    expect(response.status).toBe(status);
  });
});
