import { apiErrorSchema, observationPageSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = { supabaseId: string };

// O app sobe e o banco é zerado a cada teste: numa máquina carregada, 5 s não bastam.
jest.setTimeout(20_000);

describe('GET /projects/:project/deploy-observations', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) => builder.overrideProvider(JWKS).useValue(auth.jwks));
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

  async function read(person: Person, slug: string, query = '') {
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    return request(app.getHttpServer())
      .get(`/projects/${slug}/deploy-observations${query}`)
      .set('Authorization', `Bearer ${token}`);
  }

  // A página de um membro comum do projeto da equipe A.
  async function page(query = '') {
    const res = await read(teams.a.member, teams.a.project.slug, query);
    expect(res.status).toBe(200);
    return observationPageSchema.parse(res.body);
  }

  // `b1` é o mais antigo: a ordem é a de chegada.
  async function seed(
    count: number,
    { team, project }: Pick<Teams['a'], 'team' | 'project'> = teams.a,
    prefix = 'b',
  ) {
    await prisma.deployObservation.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        teamId: team.id,
        projectId: project.id,
        environmentName: 'lyra',
        serviceName: 'api',
        branch: `${prefix}${i + 1}`,
        receivedAt: new Date(Date.UTC(2026, 11, 1, 0, i)),
        deployedAt: new Date(Date.UTC(2026, 11, 1, 0, i)),
        dedupeKey: `${project.id}-${i}`,
      })),
    });
  }

  const branches = (result: Awaited<ReturnType<typeof page>>) =>
    result.items.map((item) => item.branch);

  it('sem deploys: uma página, vazia', async () => {
    expect(await page()).toEqual({ items: [], page: 1, pageSize: 5, total: 0, pages: 1 });
  });

  it('5 por página, do mais novo ao mais antigo, e a última pode vir incompleta', async () => {
    await seed(12);

    const first = await page();
    expect(first).toMatchObject({ page: 1, pageSize: 5, total: 12, pages: 3 });
    expect(branches(first)).toEqual(['b12', 'b11', 'b10', 'b9', 'b8']);
    expect(branches(await page('?page=2'))).toEqual(['b7', 'b6', 'b5', 'b4', 'b3']);
    expect(branches(await page('?page=3'))).toEqual(['b2', 'b1']);
  });

  it('chegados no mesmo instante, a ordem continua estável e sem repetir entre páginas', async () => {
    const at = new Date(Date.UTC(2026, 11, 1));
    await seed(12);
    await prisma.deployObservation.updateMany({ data: { receivedAt: at } });

    const seen = [...branches(await page()), ...branches(await page('?page=2'))];
    seen.push(...branches(await page('?page=3')));
    expect(new Set(seen).size).toBe(12);
  });

  it('além do fim vem a última página, com o número real', async () => {
    await seed(7);
    const result = await page('?page=200');
    expect(result).toMatchObject({ page: 2, pages: 2, total: 7 });
    expect(branches(result)).toEqual(['b2', 'b1']);
  });

  it('o item diz o que casou, a origem e o commit, sem dados internos', async () => {
    await seed(1);
    await prisma.deployObservation.updateMany({ data: { source: 'code', commit: 'abc1234' } });

    const res = await read(teams.a.member, teams.a.project.slug);
    expect(Object.keys(res.body.items[0]).sort()).toEqual([
      'branch',
      'commit',
      'deployedAt',
      'environment',
      'environmentMatched',
      'id',
      'receivedAt',
      'service',
      'serviceMatched',
      'source',
    ]);
    expect(res.body.items[0]).toMatchObject({
      source: 'code',
      commit: 'abc1234',
      environmentMatched: false,
      serviceMatched: false,
    });
  });

  it.each(['0', '-1', 'abc', '201', '1.5', ''])('recusa `page=%s`', async (value) => {
    const res = await read(teams.a.member, teams.a.project.slug, `?page=${value}`);
    expect(res.status).toBe(400);
    expect(apiErrorSchema.parse(res.body).code).toBe('VALIDATION');
  });

  it('recusa o parâmetro repetido', async () => {
    const res = await read(teams.a.member, teams.a.project.slug, '?page=1&page=2');
    expect(res.status).toBe(400);
  });

  it('não mistura equipes: a outra não lê o projeto nem os deploys', async () => {
    await seed(3);
    await seed(2, teams.b, 'vega-');

    for (const slug of [teams.b.project.slug, 'nao-existe']) {
      const res = await read(teams.a.admin, slug);
      expect(res.status).toBe(404);
      expect(apiErrorSchema.parse(res.body).code).toBe('NOT_FOUND');
    }
    expect(branches(await page())).toEqual(['b3', 'b2', 'b1']);
  });

  it('não mistura projetos da mesma equipe', async () => {
    await seed(1);
    const other = await prisma.project.create({
      data: { teamId: teams.a.team.id, name: 'Lyra', slug: 'lyra' },
    });
    await seed(2, { team: teams.a.team, project: other }, 'lyra-');

    expect(await page()).toMatchObject({ total: 1 });
    const res = await read(teams.a.member, 'lyra');
    expect(observationPageSchema.parse(res.body).items.map((item) => item.branch)).toEqual([
      'lyra-2',
      'lyra-1',
    ]);
  });

  it('sem sessão: 401', async () => {
    const res = await request(app.getHttpServer()).get(
      `/projects/${teams.a.project.slug}/deploy-observations`,
    );
    expect(res.status).toBe(401);
  });
});
