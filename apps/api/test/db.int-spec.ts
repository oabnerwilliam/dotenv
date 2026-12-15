import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';

describe('banco de testes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('_prisma_migrations está com RLS ligado', async () => {
    const rows = await app.get(PrismaService).$queryRaw<{ relrowsecurity: boolean }[]>`
      SELECT relrowsecurity FROM pg_class WHERE oid = 'public._prisma_migrations'::regclass
    `;

    expect(rows).toEqual([{ relrowsecurity: true }]);
  });

  // O Prisma não conhece estes índices: uma migração gerada poderia apagá-los sem aviso.
  it('os índices escritos à mão existem', async () => {
    const rows = await app.get(PrismaService).$queryRaw<{ name: string; definition: string }[]>`
      SELECT indexname::text AS name, indexdef AS definition
      FROM pg_indexes
      WHERE schemaname = 'public'
    `;
    const definitions = new Map(rows.map((row) => [row.name, row.definition]));

    for (const [name, columns, condition] of [
      ['invites_team_id_email_pending_key', '(team_id, email)', "'pending'"],
      ['services_project_id_lower_name_key', '(project_id, lower(name))', ''],
      [
        'environments_project_id_lower_name_active_key',
        '(project_id, lower(name))',
        'WHERE (archived_at IS NULL)',
      ],
      [
        'environments_project_id_slug_active_key',
        '(project_id, slug)',
        'WHERE (archived_at IS NULL)',
      ],
    ] as const) {
      const definition = definitions.get(name);
      expect(definition).toContain('CREATE UNIQUE INDEX');
      expect(definition).toContain(columns);
      expect(definition).toContain(condition);
    }
  });

  // Fase 4: o app deixou de ter uma equipe só. Se o índice voltasse (uma migração gerada a partir
  // de um schema antigo, por exemplo), a segunda equipe seria recusada pelo banco.
  it('o banco aceita várias equipes: o índice de equipe única e a coluna não existem mais', async () => {
    const prisma = app.get(PrismaService);
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name::text FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'teams'
    `;
    const indexes = await prisma.$queryRaw<{ name: string }[]>`
      SELECT indexname::text AS name FROM pg_indexes WHERE schemaname = 'public'
    `;
    const slugs = [`uma-${randomUUID()}`, `outra-${randomUUID()}`];

    expect(columns.map((row) => row.column_name)).not.toContain('singleton');
    expect(indexes.map((row) => row.name)).not.toContain('teams_singleton_key');
    try {
      await prisma.team.createMany({ data: slugs.map((slug) => ({ name: 'Equipe', slug })) });
      // Nasce oculta da busca e sem criador: a equipe que já existia também fica assim.
      await expect(prisma.team.findMany({ where: { slug: { in: slugs } } })).resolves.toEqual([
        expect.objectContaining({ discoverable: false, createdById: null }),
        expect.objectContaining({ discoverable: false, createdById: null }),
      ]);
    } finally {
      await prisma.team.deleteMany({ where: { slug: { in: slugs } } });
    }
  });

  // Sem o prazo no servidor, o driver desiste sozinho e devolve ao pool uma conexão ainda presa
  // na transação antiga: as gravações seguintes feitas por ela nunca seriam confirmadas.
  it('o servidor cancela uma consulta demorada em transação, e o que vem depois é gravado', async () => {
    const prisma = app.get(PrismaService);

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_sleep(4)`;
      }),
    ).rejects.toThrow(/statement timeout/);

    // Várias de uma vez, para passar por mais de uma conexão do pool.
    const slugs = Array.from({ length: 5 }, () => `prazo-${randomUUID()}`);
    await Promise.all(slugs.map((slug) => prisma.team.create({ data: { name: 'Prazo', slug } })));

    // Uma conexão independente só enxerga o que foi confirmado.
    const observer = new Client({ connectionString: process.env.DATABASE_URL });
    await observer.connect();
    try {
      const seen = await observer.query('SELECT slug FROM teams WHERE slug = ANY($1)', [slugs]);
      expect(seen.rowCount).toBe(slugs.length);
    } finally {
      await observer.end();
      await prisma.team.deleteMany({ where: { slug: { in: slugs } } });
    }
  }, 20_000);
});
