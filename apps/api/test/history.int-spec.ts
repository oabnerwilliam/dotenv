import { apiErrorSchema, type EventPage, type EventType, eventPageSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { encodeCursor } from '../src/history/cursor';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-07T12:00:00.000Z');

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('histórico do projeto', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let atlas: { id: string };
  let vega: { id: string };
  let clockNow = NOW;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(CLOCK)
        .useValue({ now: () => clockNow }),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    clockNow = NOW;
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    const projectId = teams.a.project.id;
    atlas = await prisma.environment.create({
      data: { projectId, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
    vega = await prisma.environment.create({
      data: { projectId, name: 'Vega', slug: 'vega', type: 'internal' },
    });
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const get = (query = '', project = teams.a.project.slug, person = teams.a.member) =>
    send(person, 'get', `/projects/${project}/events${query}`);
  const page = async (query = ''): Promise<EventPage> => {
    const response = await get(query);
    expect(response.status).toBe(200);
    return eventPageSchema.parse(response.body);
  };
  const at = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

  const add = (
    environmentId: string,
    occurredAt: Date,
    extra: { type?: EventType; data?: object } = {},
  ) =>
    prisma.event.create({
      data: {
        projectId: teams.a.project.id,
        environmentId,
        actorId: teams.a.member.id,
        type: 'unblocked',
        data: {},
        occurredAt,
        ...extra,
      },
    });

  it('devolve do mais recente para o mais antigo, com autor, ambiente e origem', async () => {
    await add(atlas.id, at(30));
    await add(vega.id, at(10), {
      type: 'blocked',
      data: { reason: 'infra', description: 'Troca de disco' },
    });

    const { items, nextCursor } = await page();

    expect(nextCursor).toBeNull();
    expect(items.map((item) => item.type)).toEqual(['blocked', 'unblocked']);
    expect(items[0]).toMatchObject({
      data: { type: 'blocked', reason: 'infra', description: 'Troca de disco' },
      origin: 'manual',
      occurredAt: at(10).toISOString(),
      actor: { name: teams.a.member.name },
      environment: { slug: 'vega', name: 'Vega', status: 'livre', archived: false },
    });
  });

  it('o status do ambiente é o de agora', async () => {
    await add(atlas.id, at(10));
    await prisma.block.create({
      data: {
        environmentId: atlas.id,
        userId: teams.a.member.id,
        reason: 'infra',
        description: 'x',
      },
    });

    const { items } = await page();

    expect(items[0]?.environment.status).toBe('bloqueado');
  });

  it('encerra as reservas vencidas antes de listar', async () => {
    await prisma.reservation.create({
      data: {
        environmentId: atlas.id,
        userId: teams.a.member.id,
        expiresAt: at(5),
        createdAt: at(120),
      },
    });

    const { items } = await page();

    expect(items.map((item) => item.type)).toEqual(['expired']);
    expect(items[0]?.actor).toBeNull();
    expect(items[0]?.data).toMatchObject({ reservedByName: teams.a.member.name });
  });

  it('120 eventos com horários repetidos: páginas sem repetir nem pular', async () => {
    // Quatro eventos por minuto: os horários se repetem e só o id desempata.
    for (let i = 0; i < 120; i++) await add(atlas.id, at(Math.floor(i / 4)));

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const result: EventPage = await page(
        `?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      seen.push(...result.items.map((item) => item.id));
      cursor = result.nextCursor;
      pages++;
    } while (cursor);

    expect(pages).toBe(3);
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    const all = await prisma.event.findMany({ orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }] });
    expect(seen).toEqual(all.map((row) => row.id));
  });

  it('um evento novo entre as páginas não desloca a segunda', async () => {
    for (let i = 0; i < 6; i++) await add(atlas.id, at(10 + i));
    const first = await page('?limit=3');
    const created = await add(atlas.id, at(1));

    const second = await page(`?limit=3&cursor=${encodeURIComponent(first.nextCursor as string)}`);

    expect(second.items).toHaveLength(3);
    expect(second.items.map((item) => item.id)).not.toContain(created.id);
    expect(second.nextCursor).toBeNull();
  });

  it('a página sem sobra não tem próximo cursor', async () => {
    await add(atlas.id, at(1));
    await add(atlas.id, at(2));

    await expect(page('?limit=2')).resolves.toMatchObject({ nextCursor: null });
  });

  describe('filtros', () => {
    beforeEach(async () => {
      await add(atlas.id, at(60 * 24 * 10), {
        type: 'reserved',
        data: { expiresAt: null, ticketKey: null, note: null },
      });
      await add(atlas.id, at(60), { type: 'blocked', data: { reason: 'infra', description: 'x' } });
      await add(vega.id, at(30), { type: 'blocked', data: { reason: 'other', description: 'y' } });
      await add(vega.id, at(20));
    });

    const types = async (query: string) => (await page(query)).items.map((item) => item.type);

    it('por ambiente', async () => {
      await expect(types('?environment=vega')).resolves.toEqual(['unblocked', 'blocked']);
    });

    it('por tipo', async () => {
      await expect(types('?type=blocked')).resolves.toEqual(['blocked', 'blocked']);
    });

    it('por período: o instante de `from` ainda entra', async () => {
      await expect(types(`?from=${encodeURIComponent(at(60).toISOString())}`)).resolves.toEqual([
        'unblocked',
        'blocked',
        'blocked',
      ]);
    });

    it('combinados', async () => {
      const from = encodeURIComponent(at(45).toISOString());
      await expect(types(`?environment=vega&type=blocked&from=${from}`)).resolves.toEqual([
        'blocked',
      ]);
    });

    it('ambiente sem eventos ou desconhecido devolve página vazia', async () => {
      await expect(page('?environment=inexistente')).resolves.toEqual({
        items: [],
        nextCursor: null,
      });
    });
  });

  describe('ambientes arquivados', () => {
    it('os eventos continuam visíveis, marcados como arquivados e sem status', async () => {
      await add(atlas.id, at(10));
      await prisma.environment.update({ where: { id: atlas.id }, data: { archivedAt: at(5) } });

      const { items } = await page();

      expect(items[0]?.environment).toMatchObject({ slug: 'atlas', status: null, archived: true });
    });

    it('o filtro usa o ativo com o slug; sem ativo, o arquivado mais recente', async () => {
      const projectId = teams.a.project.id;
      const old = await prisma.environment.create({
        data: { projectId, name: 'Velho', slug: 'zeta', type: 'internal', archivedAt: at(500) },
      });
      const recent = await prisma.environment.create({
        data: { projectId, name: 'Recente', slug: 'zeta', type: 'internal', archivedAt: at(100) },
      });
      const oldEvent = await add(old.id, at(400));
      const recentEvent = await add(recent.id, at(300));

      expect((await page('?environment=zeta')).items.map((item) => item.id)).toEqual([
        recentEvent.id,
      ]);

      // Com um ambiente ativo de mesmo slug, só os eventos dele.
      const active = await prisma.environment.create({
        data: { projectId, name: 'Novo', slug: 'zeta', type: 'internal' },
      });
      const activeEvent = await add(active.id, at(200));
      const ids = (await page('?environment=zeta')).items.map((item) => item.id);
      expect(ids).toEqual([activeEvent.id]);
      expect(ids).not.toContain(oldEvent.id);
    });
  });

  it('autor removido da equipe continua identificado', async () => {
    await add(atlas.id, at(10));
    await prisma.membership.deleteMany({ where: { userId: teams.a.member.id } });

    // A pessoa removida não consulta mais; quem consulta é o administrador.
    const response = await get('', teams.a.project.slug, teams.a.admin);
    const parsed = eventPageSchema.parse(response.body);

    expect(parsed.items[0]?.actor).toEqual({ name: teams.a.member.name });
  });

  describe('entrada inválida', () => {
    it.each([
      '?cursor=nao-e-cursor',
      `?cursor=${Buffer.from('2026-12-07T12:00:00.000Z|nao-uuid').toString('base64url')}`,
      '?limit=0',
      '?limit=101',
      '?limit=abc',
      '?type=desconhecido',
      '?from=ontem',
      '?environment=Slug%20Inválido',
    ])('%s → 400', async (query) => {
      const response = await get(query);

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body).code).toBe('VALIDATION');
    });

    it('um cursor bem formado é aceito', async () => {
      const cursor = encodeCursor({ occurredAt: NOW, id: '00000000-0000-4000-8000-000000000000' });

      expect((await get(`?cursor=${encodeURIComponent(cursor)}`)).status).toBe(200);
    });
  });

  describe('isolamento', () => {
    it('o projeto de outra equipe é 404, igual a um projeto inexistente', async () => {
      await add(atlas.id, at(10));

      const other = await get('', teams.b.project.slug);
      const missing = await get('', 'nao-existe');

      expect(other.status).toBe(404);
      expect(other.body).toEqual(missing.body);
    });

    it('a outra equipe não vê os eventos', async () => {
      await add(atlas.id, at(10));

      const response = await get('', teams.a.project.slug, teams.b.member);

      expect(response.status).toBe(404);
    });

    it('sem token, 401', async () => {
      const response = await import('supertest').then(({ default: request }) =>
        request(app.getHttpServer()).get(`/projects/${teams.a.project.slug}/events`),
      );

      expect(response.status).toBe(401);
    });
  });
});
