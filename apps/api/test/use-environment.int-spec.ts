import { apiErrorSchema, type EnvironmentView, environmentViewSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-22T12:00:00.000Z');

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('usar o ambiente', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let clockNow = NOW;
  let environment: { id: string; slug: string };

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
    environment = await prisma.environment.create({
      data: { projectId: teams.a.project.id, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (action: string, slug = environment.slug) =>
    `/projects/${teams.a.project.slug}/environments/${slug}/${action}`;
  const use = (body: object, person: Person = teams.a.member) =>
    send(person, 'post', path('use'), body);
  const reserve = (person: Person = teams.a.member) =>
    send(person, 'post', path('reservation'), {
      duration: 'D1',
      ticketKey: 'ACME-1',
      ticketTitle: 'Frete',
      note: null,
    });
  const setDev = (devName: string | null, qaName: string | null = null) =>
    prisma.environment.update({ where: { id: environment.id }, data: { devName, qaName } });
  const events = () => prisma.event.findMany({ orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] });
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });

  async function ok(response: Awaited<ReturnType<typeof use>>): Promise<EnvironmentView> {
    expect(response.status).toBe(200);
    return environmentViewSchema.parse(response.body);
  }

  function expectError(response: Awaited<ReturnType<typeof use>>, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(apiErrorSchema.parse(response.body)).toMatchObject({ code });
  }

  async function reserved(by: Person = teams.a.member) {
    const response = await reserve(by);
    expect(response.status).toBe(201);
    return environmentViewSchema.parse(response.body);
  }

  it('livre: marca "em uso" com o Dev, mantém o QA e grava o evento', async () => {
    await setDev('Ana', 'Bia');

    const view = await ok(await use({ expectedReservationId: null, version: 0 }));

    expect(view).toMatchObject({
      status: 'uso',
      statusSince: NOW.toISOString(),
      version: 1,
      dev: { name: 'Ana' },
      qa: { name: 'Bia' },
    });
    expect(await row()).toMatchObject({ usage: 'in_use', usageOrigin: 'manual', version: 1 });
    expect((await events()).at(-1)).toMatchObject({
      type: 'used',
      actorId: teams.a.member.id,
      data: { kind: 'free' },
    });
  });

  it('livre sem Dev: 400 no devName e nada muda', async () => {
    const response = await use({ expectedReservationId: null, version: 0 });

    expectError(response, 400, 'VALIDATION');
    expect(apiErrorSchema.parse(response.body).fields).toHaveProperty('devName');
    expect(await row()).toMatchObject({ usage: 'free', version: 0 });
    expect(await events()).toHaveLength(0);
  });

  it('reservado por mim: encerra a reserva e mantém ticket, Dev e QA', async () => {
    await setDev('Ana', 'Bia');
    const before = await reserved();
    clockNow = new Date('2026-12-22T13:00:00.000Z');

    const view = await ok(
      await use({ expectedReservationId: before.reservation?.id, version: before.version }),
    );

    expect(view).toMatchObject({
      status: 'uso',
      statusSince: clockNow.toISOString(),
      version: before.version + 1,
      reservation: null,
      ticket: { key: 'ACME-1', title: 'Frete' },
      dev: { name: 'Ana' },
      qa: { name: 'Bia' },
    });
    expect(await prisma.reservation.findFirstOrThrow()).toMatchObject({
      endedAt: clockNow,
      endedById: teams.a.member.id,
      endReason: 'used',
    });
    expect((await events()).at(-1)).toMatchObject({
      type: 'used',
      actorId: teams.a.member.id,
      data: { kind: 'reservation' },
    });
  });

  it('reservado sem Dev: 400 e a reserva continua aberta', async () => {
    const before = await reserved();

    expectError(
      await use({ expectedReservationId: before.reservation?.id, version: before.version }),
      400,
      'VALIDATION',
    );
    expect(await prisma.reservation.count({ where: { endedAt: null } })).toBe(1);
    expect((await row()).usage).toBe('free');
  });

  it('reservado por outra pessoa: o membro leva 403 e o admin pode', async () => {
    await setDev('Ana');
    const before = await reserved();
    const body = { expectedReservationId: before.reservation?.id, version: before.version };
    const other = await prisma.user.create({
      data: { supabaseId: crypto.randomUUID(), email: 'outro@acme.example', name: 'Outro' },
    });
    await prisma.membership.create({
      data: { teamId: teams.a.team.id, userId: other.id, role: 'member' },
    });

    expectError(await use(body, other), 403, 'FORBIDDEN');
    expect(await prisma.reservation.count({ where: { endedAt: null } })).toBe(1);

    const view = await ok(await use(body, teams.a.admin));
    expect(view.status).toBe('uso');
  });

  it('reserva errada, versão velha, já em uso ou bloqueado: 409 STATE_CHANGED', async () => {
    await setDev('Ana');
    const before = await reserved();

    expectError(
      await use({ expectedReservationId: crypto.randomUUID(), version: before.version }),
      409,
      'STATE_CHANGED',
    );
    expectError(
      await use({ expectedReservationId: before.reservation?.id, version: before.version - 1 }),
      409,
      'STATE_CHANGED',
    );
    // Reservado: `null` quer dizer que a pessoa viu o ambiente livre.
    expectError(
      await use({ expectedReservationId: null, version: before.version }),
      409,
      'STATE_CHANGED',
    );

    const view = await ok(
      await use({ expectedReservationId: before.reservation?.id, version: before.version }),
    );
    expectError(
      await use({ expectedReservationId: null, version: view.version }),
      409,
      'STATE_CHANGED',
    );

    await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'free' } });
    const blocked = await send(teams.a.member, 'post', path('block'), {
      reason: 'db_migration',
      description: 'Migração em andamento',
      forecast: null,
    });
    expect(blocked.status).toBe(201);
    expectError(
      await use({ expectedReservationId: null, version: (await row()).version }),
      409,
      'STATE_CHANGED',
    );
  });

  it('reserva vencida: 409, e o ambiente volta a livre sem virar "em uso"', async () => {
    await setDev('Ana');
    const response = await send(teams.a.member, 'post', path('reservation'), {
      duration: 'H4',
      ticketKey: null,
      ticketTitle: null,
      note: null,
    });
    const before = environmentViewSchema.parse(response.body);
    clockNow = new Date('2026-12-22T17:00:00.000Z');

    expectError(
      await use({ expectedReservationId: before.reservation?.id, version: before.version }),
      409,
      'STATE_CHANGED',
    );
    expect((await row()).usage).toBe('free');
    expect((await events()).map((event) => event.type)).toEqual(['reserved', 'expired']);
  });

  it('ticket pelas branches: preenche se o ambiente não tem ticket, e não troca o que existe', async () => {
    await setDev('Ana');
    const service = await prisma.service.create({
      data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
    });
    await prisma.environmentService.create({
      data: { environmentId: environment.id, serviceId: service.id, branch: 'feat/ACME-7-frete' },
    });

    const view = await ok(await use({ expectedReservationId: null, version: 0 }));

    expect(view.ticket).toMatchObject({ key: 'ACME-7' });
    expect((await events()).at(-1)).toMatchObject({ type: 'used' });

    // Com ticket já gravado, o das branches não o troca.
    await prisma.environment.update({
      where: { id: environment.id },
      data: { usage: 'free', ticketKey: 'ACME-1' },
    });
    const again = await ok(await use({ expectedReservationId: null, version: (await row()).version }));
    expect(again.ticket).toMatchObject({ key: 'ACME-1' });
  });

  it('duas chamadas ao mesmo tempo: uma passa e a outra recebe 409', async () => {
    await setDev('Ana');
    const before = await reserved();
    const body = { expectedReservationId: before.reservation?.id, version: before.version };

    const [first, second] = await Promise.all([use(body), use(body)]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(await prisma.event.count({ where: { type: 'used' } })).toBe(1);
  });

  it('outra equipe: 404 e nada muda', async () => {
    await setDev('Ana');
    const response = await use({ expectedReservationId: null, version: 0 }, teams.b.member);

    expect(response.status).toBe(404);
    expect((await row()).usage).toBe('free');
  });
});
