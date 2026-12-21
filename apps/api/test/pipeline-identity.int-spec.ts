import type { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

// Aviso do pipeline pela identidade do job (fase 4, história 02). Os blocos seguem as tarefas da
// história: a tabela (A2), o aviso autenticado (A4) e a administração no painel (A5).
describe('aviso do pipeline por identidade', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;

  beforeAll(async () => {
    app = await createApp();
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
      await expect(add(teams.b.project.id, teams.b.team.id, 'acme/atlas-api')).resolves.toBeDefined();
    });
  });
});
