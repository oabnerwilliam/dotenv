import { apiErrorSchema, type EnvironmentView, environmentViewSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { fakeProviders, fakeTicket, fakeTickets } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const LATER = new Date('2026-12-22T13:00:00.000Z');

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
        .useValue({ now: () => clockNow })
        .overrideProvider(ProviderRegistry)
        .useValue(new ProviderRegistry(fakeProviders))
        .overrideProvider(BASE_URL_RESOLVER)
        .useValue(async () => ['203.0.113.10']),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    clockNow = NOW;
    fakeTickets.reset();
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

  describe('reservado sem Dev', () => {
    const connect = () => connectTracker(send, teams.a.admin, teams.a.project.slug);
    const assigned = (key: string, assignee: string | null) => {
      fakeTickets.byKey = { [key]: { ...fakeTicket(key, 'Frete'), assignee } };
    };
    const branch = async (name: string) => {
      const service = await prisma.service.create({
        data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
      });
      await prisma.environmentService.create({
        data: { environmentId: environment.id, serviceId: service.id, branch: name },
      });
    };
    // `linked`: o ticket escolhido na busca, que segue o gerenciador; digitado à mão, não segue.
    const useReserved = async (ticketKey: string | null = 'ACME-1', linked = false) => {
      const response = await send(teams.a.member, 'post', path('reservation'), {
        duration: 'D1',
        ticketKey,
        ticketTitle: null,
        ticketLinked: linked,
        note: null,
      });
      const before = environmentViewSchema.parse(response.body);
      fakeTickets.reads = [];
      // Um instante depois, para o Histórico ordenar a reserva antes do uso.
      clockNow = LATER;
      return ok(await use({ expectedReservationId: before.reservation?.id, version: before.version }));
    };

    it('o responsável do ticket vira o Dev, com origem tarefas e o evento dele', async () => {
      await connect();
      assigned('ACME-1', 'Carla');

      const view = await useReserved('ACME-1', true);

      expect(view).toMatchObject({
        status: 'uso',
        reservation: null,
        dev: { name: 'Carla', origin: 'tracker' },
        devDetected: 'Carla',
      });
      expect((await events()).slice(-2)).toMatchObject([
        { type: 'used', actorId: teams.a.member.id, data: { kind: 'reservation' } },
        {
          type: 'edited',
          actorId: null,
          origin: 'tracker',
          occurredAt: new Date(LATER.getTime() + 1),
          data: { changes: [{ field: 'dev', from: null, to: 'Carla' }] },
        },
      ]);
      expect(fakeTickets.reads).toEqual(['ACME-1']);
    });

    // Um Dev "tarefas" num ticket que não segue o gerenciador nunca seria atualizado.
    it('ticket digitado à mão: o responsável vira o Dev, marcado como manual', async () => {
      await connect();
      assigned('ACME-1', 'Carla');

      const view = await useReserved();

      expect(view).toMatchObject({
        ticket: { key: 'ACME-1', origin: 'manual' },
        dev: { name: 'Carla', origin: 'manual' },
        devDetected: null,
      });
      expect((await events()).at(-1)).toMatchObject({
        type: 'edited',
        origin: 'tracker',
        data: { changes: [{ field: 'dev', from: null, to: 'Carla' }] },
      });
    });

    const turnOff = (option: object) =>
      prisma.project.update({ where: { id: teams.a.project.id }, data: option });

    it('com "Dev acompanha" desligado: entra em uso sem Dev e o responsável fica como detectado', async () => {
      await connect();
      await turnOff({ autoFollowAssignee: false });
      assigned('ACME-1', 'Carla');

      const view = await useReserved('ACME-1', true);

      expect(view).toMatchObject({ status: 'uso', dev: null, devDetected: 'Carla' });
      expect((await events()).at(-1)).toMatchObject({ type: 'used' });
    });

    it('com "Dev acompanha" desligado e ticket digitado à mão: nem Dev nem detectado', async () => {
      await connect();
      await turnOff({ autoFollowAssignee: false });
      assigned('ACME-1', 'Carla');

      const view = await useReserved();

      expect(view).toMatchObject({ status: 'uso', dev: null, devDetected: null });
      expect((await events()).at(-1)).toMatchObject({ type: 'used' });
    });

    it('com o ticket pela branch desligado: não preenche, e não há o que perguntar', async () => {
      await connect();
      await turnOff({ autoFillTicket: false });
      await branch('feat/ACME-7-frete');
      assigned('ACME-7', 'Carla');

      const view = await useReserved(null);

      expect(view).toMatchObject({ status: 'uso', ticket: null, dev: null });
      expect((await events()).at(-1)!.data).not.toHaveProperty('ticketKey');
      expect(fakeTickets.reads).toEqual([]);
    });

    it('o ticket vem das branches: entra no evento de uso, e o responsável também', async () => {
      await connect();
      await branch('feat/ACME-7-frete');
      assigned('ACME-7', 'Carla');

      const view = await useReserved(null);

      expect(view).toMatchObject({
        ticket: { key: 'ACME-7', origin: 'tracker' },
        dev: { name: 'Carla', origin: 'tracker' },
      });
      expect((await events()).find((event) => event.type === 'used')?.data).toEqual({
        kind: 'reservation',
        ticketKey: 'ACME-7',
      });
    });

    it.each([
      ['sem responsável', async () => assigned('ACME-1', null)],
      ['com o ticket inexistente', async () => {}],
      ['com a plataforma fora do ar', async () => void (fakeTickets.down = true)],
    ])('%s: entra em uso sem Dev', async (_, arrange) => {
      await connect();
      await arrange();

      const view = await useReserved();

      expect(view).toMatchObject({ status: 'uso', reservation: null, dev: null });
      expect((await events()).map((event) => event.type)).toEqual(['reserved', 'used']);
    });

    it('sem conexão de tarefas: entra em uso sem Dev', async () => {
      assigned('ACME-1', 'Carla');

      expect(await useReserved()).toMatchObject({ status: 'uso', dev: null });
      expect(fakeTickets.reads).toEqual([]);
    });

    it('sem ticket e com a branch sem chave: entra em uso sem Dev e sem perguntar', async () => {
      await connect();
      await branch('feat/frete');

      expect(await useReserved(null)).toMatchObject({ status: 'uso', ticket: null, dev: null });
      expect(fakeTickets.reads).toEqual([]);
    });

    it('com o Dev já preenchido, a plataforma não é chamada', async () => {
      await connect();
      await setDev('Ana');
      assigned('ACME-1', 'Carla');

      expect(await useReserved()).toMatchObject({ dev: { name: 'Ana', origin: 'manual' } });
      expect(fakeTickets.reads).toEqual([]);
    });

    it('quem não pode usar leva 403 sem a plataforma ser consultada', async () => {
      await connect();
      assigned('ACME-1', 'Carla');
      const before = await reserved(teams.a.admin);

      expectError(
        await use({ expectedReservationId: before.reservation?.id, version: before.version }),
        403,
        'FORBIDDEN',
      );
      expect(fakeTickets.reads).toEqual([]);
    });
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
