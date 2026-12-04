import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

// Teto de tempo do `GET board` no pior caso permitido (registrado na revisão da história 07):
// 50 ambientes com 50 serviços, branches de 255 caracteres e um padrão de ticket patológico. O
// mesmo texto de branch se repete entre ambientes, e o extrator guarda o resultado por texto.
// Sem isso a leitura levava cerca de 5 s; com ele, menos de 0,3 s. O teto é folgado de propósito,
// para não falhar em máquina lenta.
const CEILING_MS = 2000;
const WORST_CASE_PATTERNS = ['(?:a*b|)', String.raw`[A-Z]+-\d+`];

describe('custo do board no pior caso', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) => builder.overrideProvider(JWKS).useValue(auth.jwks));
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  it.each(WORST_CASE_PATTERNS)(
    '50 ambientes x 50 serviços com o padrão %s',
    async (pattern) => {
      await resetDb(prisma);
      const teams = await createTwoTeams(prisma);
      const projectId = teams.a.project.id;
      await prisma.project.update({ where: { id: projectId }, data: { ticketRegex: pattern } });
      const services = [];
      for (let order = 0; order < 50; order++) {
        services.push(
          await prisma.service.create({
            data: { projectId, name: `s${order}`, order, baseBranch: 'main' },
          }),
        );
      }
      const branch = 'a'.repeat(255);
      for (let index = 0; index < 50; index++) {
        const environment = await prisma.environment.create({
          data: { projectId, name: `e${index}`, slug: `e${index}`, type: 'internal' },
        });
        await prisma.environmentService.createMany({
          data: services.map((service) => ({
            environmentId: environment.id,
            serviceId: service.id,
            branch,
            deployedAt: new Date(),
          })),
        });
      }

      const send = apiClient(() => ({ app, auth }));
      const started = Date.now();
      const response = await send(teams.a.member, 'get', `/projects/${teams.a.project.slug}/board`);
      const elapsed = Date.now() - started;

      expect(response.status).toBe(200);
      expect(response.body.environments).toHaveLength(50);
      expect(elapsed).toBeLessThan(CEILING_MS);
    },
    120_000,
  );
});
