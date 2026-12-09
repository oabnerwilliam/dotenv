import {
  apiErrorSchema,
  boardSchema,
  type EnvironmentView,
  environmentViewSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const NOT_FOUND = { code: 'NOT_FOUND', message: 'Ambiente não encontrado.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('reservar e liberar', () => {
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
  const path = (action: string, slug = environment.slug, project = teams.a.project.slug) =>
    `/projects/${project}/environments/${slug}/${action}`;
  const reserve = (
    body: object = {},
    person: Person = teams.a.member,
    slug?: string,
    project?: string,
  ) =>
    send(person, 'post', path('reservation', slug, project), {
      duration: 'H4',
      ticketKey: null,
      ticketTitle: null,
      note: null,
      ...body,
    });
  const release = (body: object, person: Person = teams.a.member) =>
    send(person, 'post', path('release'), { note: null, ...body });
  const board = async (person: Person = teams.a.member) => {
    const response = await send(person, 'get', `/projects/${teams.a.project.slug}/board`);
    expect(response.status).toBe(200);
    return boardSchema.parse(response.body).environments;
  };

  async function ok(response: Awaited<ReturnType<typeof reserve>>): Promise<EnvironmentView> {
    expect(response.status).toBeLessThan(300);
    expect(response.body).toStrictEqual(environmentViewSchema.parse(response.body));
    return environmentViewSchema.parse(response.body);
  }

  function expectError(
    response: Awaited<ReturnType<typeof reserve>>,
    status: number,
    code: string,
  ) {
    expect(response.status).toBe(status);
    expect(apiErrorSchema.parse(response.body)).toMatchObject({ code });
  }

  const events = () => prisma.event.findMany({ orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] });
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });
  const openReservations = () => prisma.reservation.findMany({ where: { endedAt: null } });

  describe('reservar', () => {
    it('reserva em nome de quem pediu, com prazo, e vira o status do ambiente', async () => {
      const view = await ok(await reserve({ duration: 'H4', note: 'Teste do frete' }));

      expect(view).toMatchObject({
        status: 'reservado',
        statusSince: NOW.toISOString(),
        version: 1,
        reservation: {
          by: { userId: teams.a.member.id, name: teams.a.member.name },
          expiresAt: '2026-12-07T16:00:00.000Z',
          note: 'Teste do frete',
          createdAt: NOW.toISOString(),
        },
      });
      const [event, ...others] = await events();
      expect(others).toHaveLength(0);
      expect(event).toMatchObject({
        type: 'reserved',
        actorId: teams.a.member.id,
        occurredAt: NOW,
        data: { expiresAt: '2026-12-07T16:00:00.000Z', ticketKey: null, note: 'Teste do frete' },
      });
    });

    it('"até liberar" não tem prazo', async () => {
      const view = await ok(await reserve({ duration: 'UNTIL_RELEASED' }));
      expect(view.reservation?.expiresAt).toBeNull();
    });

    it('o ticket informado passa a ser o do ambiente; sem ticket, o que havia fica', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { ticketKey: 'ACME-9', ticketTitle: 'Antigo', ticketStatus: 'Em teste' },
      });
      const first = await ok(await reserve({}));
      expect(first.ticket).toMatchObject({ key: 'ACME-9', title: 'Antigo' });
      await release({ expectedReservationId: first.reservation?.id, version: first.version });

      await prisma.environment.update({
        where: { id: environment.id },
        data: { ticketKey: 'ACME-9', ticketStatus: 'Em teste' },
      });
      const second = await ok(await reserve({ ticketKey: 'ACME-1', ticketTitle: 'Frete' }));
      expect(second.ticket).toMatchObject({ key: 'ACME-1', title: 'Frete', status: null });
    });

    it('recusa entrada inválida com 400', async () => {
      expectError(await reserve({ duration: 'X' }), 400, 'VALIDATION');
      expectError(await reserve({ note: 'A'.repeat(501) }), 400, 'VALIDATION');
      expect(await openReservations()).toHaveLength(0);
    });

    it('ambiente em uso ou já reservado: 409 STATE_CHANGED, sem mudar nada', async () => {
      await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'in_use' } });
      expectError(await reserve(), 409, 'STATE_CHANGED');

      await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'free' } });
      await ok(await reserve());
      expectError(await reserve({}, teams.a.admin), 409, 'STATE_CHANGED');
      expect(await openReservations()).toHaveLength(1);
      expect(await events()).toHaveLength(1);
    });

    it('10 reservas ao mesmo tempo: exatamente uma vale', async () => {
      const responses = await Promise.all(Array.from({ length: 10 }, () => reserve()));

      expect(responses.filter((r) => r.status === 200 || r.status === 201)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(9);
      expect(await openReservations()).toHaveLength(1);
      expect(await events()).toHaveLength(1);
      expect((await row()).version).toBe(1);
    });

    it('o banco recusa uma segunda reserva aberta no mesmo ambiente', async () => {
      const data = { environmentId: environment.id, userId: teams.a.member.id };
      await prisma.reservation.create({ data });
      await expect(prisma.reservation.create({ data })).rejects.toThrow();
    });

    it('outra equipe e ambiente inexistente: 404', async () => {
      const intruder = teams.b.member;
      expect(await reserve({}, intruder)).toMatchObject({ status: 404 });
      expectError(await reserve({}, teams.a.member, 'nao-existe'), 404, 'NOT_FOUND');
      expect((await reserve({}, teams.a.member, 'nao-existe')).body).toMatchObject(NOT_FOUND);
      expect(await openReservations()).toHaveLength(0);
    });
  });

  describe('liberar', () => {
    async function reserved(by: Person = teams.a.member) {
      return ok(await reserve({ ticketKey: 'ACME-1', ticketTitle: 'Frete' }, by));
    }

    it('quem reservou libera: volta a livre, limpa ticket, Dev e QA e mantém as branches', async () => {
      const service = await prisma.service.create({
        data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
      });
      await prisma.environmentService.create({
        data: { environmentId: environment.id, serviceId: service.id, branch: 'feat/frete' },
      });
      await prisma.environment.update({
        where: { id: environment.id },
        data: { devName: 'Ana', qaName: 'Bia' },
      });
      const before = await reserved();
      clockNow = new Date('2026-12-07T13:00:00.000Z');

      const view = await ok(
        await release({
          expectedReservationId: before.reservation?.id,
          version: before.version,
          note: 'Terminei',
        }),
      );

      expect(view).toMatchObject({
        status: 'livre',
        statusSince: clockNow.toISOString(),
        version: before.version + 1,
        reservation: null,
        ticket: null,
        dev: null,
        devDetected: null,
        qa: null,
      });
      expect(view.services[0]?.branch).toBe('feat/frete');
      expect(await prisma.reservation.findFirstOrThrow()).toMatchObject({
        endedAt: clockNow,
        endedById: teams.a.member.id,
        endReason: 'released',
      });
      expect((await events()).at(-1)).toMatchObject({
        type: 'released',
        actorId: teams.a.member.id,
        data: { kind: 'reservation', note: 'Terminei' },
      });
    });

    it('o admin libera a reserva de outra pessoa; outro membro leva 403', async () => {
      const other = await prisma.user.create({
        data: {
          supabaseId: crypto.randomUUID(),
          email: 'membro2@acme.example',
          name: 'Segundo Membro',
        },
      });
      await prisma.membership.create({
        data: { teamId: teams.a.team.id, userId: other.id, role: 'member' },
      });
      const before = await reserved();
      const body = { expectedReservationId: before.reservation?.id, version: before.version };

      expectError(await release(body, other), 403, 'FORBIDDEN');
      expect(await openReservations()).toHaveLength(1);

      const view = await ok(await release(body, teams.a.admin));
      expect(view.status).toBe('livre');
    });

    it('uso manual: qualquer membro libera, e o evento diz que foi o uso', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { usage: 'in_use', ticketKey: 'ACME-2', devName: 'Ana' },
      });
      const view = await ok(await release({ expectedReservationId: null, version: 0 }));

      expect(view).toMatchObject({ status: 'livre', ticket: null, dev: null, version: 1 });
      expect((await events()).at(-1)).toMatchObject({
        type: 'released',
        data: { kind: 'usage', note: null },
      });
    });

    it('reserva errada, versão velha ou ambiente livre: 409 STATE_CHANGED', async () => {
      const before = await reserved();
      expectError(
        await release({ expectedReservationId: crypto.randomUUID(), version: before.version }),
        409,
        'STATE_CHANGED',
      );
      expectError(
        await release({
          expectedReservationId: before.reservation?.id,
          version: before.version - 1,
        }),
        409,
        'STATE_CHANGED',
      );
      expectError(
        await release({ expectedReservationId: null, version: before.version }),
        409,
        'STATE_CHANGED',
      );

      await ok(
        await release({ expectedReservationId: before.reservation?.id, version: before.version }),
      );
      expectError(
        await release({
          expectedReservationId: before.reservation?.id,
          version: before.version + 1,
        }),
        409,
        'STATE_CHANGED',
      );
      expectError(
        await release({ expectedReservationId: null, version: before.version + 1 }),
        409,
        'STATE_CHANGED',
      );
    });

    it('liberar depois de vencer: 409, um só evento de expiração, nenhum de liberação', async () => {
      const before = await reserved();
      clockNow = new Date('2026-12-07T16:00:00.000Z');

      expectError(
        await release({ expectedReservationId: before.reservation?.id, version: before.version }),
        409,
        'STATE_CHANGED',
      );
      const types = (await events()).map((event) => event.type);
      expect(types).toEqual(['reserved', 'expired']);
    });

    it('outra equipe: 404', async () => {
      await reserved();
      const response = await release({ expectedReservationId: null, version: 0 }, teams.b.member);
      expect(response.status).toBe(404);
    });
  });

  describe('expiração na leitura e arquivar', () => {
    it('o board encerra a reserva vencida, com o evento no horário do vencimento', async () => {
      await ok(await reserve({ duration: 'H4' }));
      clockNow = new Date('2026-12-07T20:00:00.000Z');

      const [view] = await board();
      expect(view).toMatchObject({ status: 'livre', reservation: null, version: 2 });
      await board();
      const expired = (await events()).filter((event) => event.type === 'expired');
      expect(expired).toHaveLength(1);
      expect(expired[0]?.occurredAt).toEqual(new Date('2026-12-07T16:00:00.000Z'));
    });

    it('uma nova reserva vale depois que a anterior venceu', async () => {
      await ok(await reserve({ duration: 'H4' }));
      clockNow = new Date('2026-12-07T20:00:00.000Z');

      const view = await ok(await reserve({ duration: 'D1' }, teams.a.admin));
      expect(view.reservation?.by.userId).toBe(teams.a.admin.id);
    });

    it('não arquiva um ambiente com reserva aberta', async () => {
      await ok(await reserve({ duration: 'UNTIL_RELEASED' }));
      const response = await send(
        teams.a.admin,
        'post',
        `/projects/${teams.a.project.slug}/environments/${environment.slug}/archive`,
      );

      expectError(response, 409, 'CONFLICT');
      expect((await row()).archivedAt).toBeNull();
    });
  });
});
