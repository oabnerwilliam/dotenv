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

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('bloquear e desbloquear', () => {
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
  const block = (body: object = {}, person: Person = teams.a.member, slug?: string) =>
    send(person, 'post', path('block', slug), {
      reason: 'db_migration',
      description: 'Migração em andamento',
      forecast: null,
      ...body,
    });
  const unblock = (body: object, person: Person = teams.a.member) =>
    send(person, 'post', path('unblock'), body);
  const reserve = (person: Person = teams.a.member, duration = 'H4') =>
    send(person, 'post', path('reservation'), {
      duration,
      ticketKey: null,
      ticketTitle: null,
      note: null,
    });
  const release = (view: EnvironmentView) =>
    send(teams.a.member, 'post', path('release'), {
      expectedReservationId: view.reservation?.id ?? null,
      version: view.version,
      note: null,
    });
  const board = async (person: Person = teams.a.member) => {
    const response = await send(person, 'get', `/projects/${teams.a.project.slug}/board`);
    expect(response.status).toBe(200);
    return boardSchema.parse(response.body).environments;
  };

  async function ok(response: Awaited<ReturnType<typeof block>>): Promise<EnvironmentView> {
    expect(response.status).toBeLessThan(300);
    expect(response.body).toStrictEqual(environmentViewSchema.parse(response.body));
    return environmentViewSchema.parse(response.body);
  }

  function expectError(response: Awaited<ReturnType<typeof block>>, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(apiErrorSchema.parse(response.body)).toMatchObject({ code });
  }

  const events = () => prisma.event.findMany({ orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] });
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });
  const openBlocks = () => prisma.block.findMany({ where: { endedAt: null } });

  describe('bloquear', () => {
    it('bloqueia um ambiente livre, em nome de quem pediu', async () => {
      const view = await ok(
        await block({
          reason: 'infra',
          description: '  Troca de rede  ',
          forecast: '2026-12-07T18:00:00.000Z',
        }),
      );

      expect(view).toMatchObject({
        status: 'bloqueado',
        statusSince: NOW.toISOString(),
        usage: 'free',
        block: {
          by: { userId: teams.a.member.id, name: teams.a.member.name },
          reason: 'infra',
          description: 'Troca de rede',
          forecast: '2026-12-07T18:00:00.000Z',
          createdAt: NOW.toISOString(),
        },
      });
      const [event, ...others] = await events();
      expect(others).toHaveLength(0);
      expect(event).toMatchObject({
        type: 'blocked',
        actorId: teams.a.member.id,
        occurredAt: NOW,
        data: { reason: 'infra', description: 'Troca de rede' },
      });
    });

    it('bloqueia um ambiente reservado e um em uso, sem tocar na reserva nem no uso', async () => {
      const reserved = await prisma.environment.create({
        data: { projectId: teams.a.project.id, name: 'Beta', slug: 'beta', type: 'internal' },
      });
      await prisma.reservation.create({
        data: { environmentId: reserved.id, userId: teams.a.admin.id, expiresAt: null },
      });
      expect((await ok(await block({}, teams.a.member, 'beta'))).status).toBe('bloqueado');
      expect(await prisma.reservation.count({ where: { endedAt: null } })).toBe(1);

      await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'in_use' } });
      const view = await ok(await block());
      expect(view).toMatchObject({ status: 'bloqueado', usage: 'in_use' });
    });

    it('não mexe nos dados do ambiente: a versão continua a mesma', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { usage: 'in_use', ticketKey: 'ACME-1', devName: 'Caio' },
      });
      const before = await row();
      await ok(await block());
      const after = await row();
      expect(after).toMatchObject({
        version: before.version,
        usage: 'in_use',
        ticketKey: 'ACME-1',
        devName: 'Caio',
      });
    });

    it('o board mostra o bloqueio', async () => {
      await ok(await block({ reason: 'broken_deploy', description: 'Build vermelho' }));
      const [view] = await board();
      expect(view).toMatchObject({
        status: 'bloqueado',
        block: { reason: 'broken_deploy', description: 'Build vermelho' },
      });
    });

    it('recusa entrada inválida com 400', async () => {
      for (const body of [
        { description: '   ' },
        { description: '' },
        { description: 'a'.repeat(281) },
        { reason: 'tedio' },
        { forecast: 'amanhã' },
      ]) {
        expectError(await block(body), 400, 'VALIDATION');
      }
      expect(await openBlocks()).toHaveLength(0);
      expect(await events()).toHaveLength(0);
    });

    it('já bloqueado: 409 STATE_CHANGED, sem segundo bloqueio nem evento', async () => {
      await ok(await block());
      expectError(await block({}, teams.a.admin), 409, 'STATE_CHANGED');
      expect(await openBlocks()).toHaveLength(1);
      expect(await events()).toHaveLength(1);
    });

    it('10 bloqueios ao mesmo tempo: exatamente um vale', async () => {
      const responses = await Promise.all(Array.from({ length: 10 }, () => block()));

      expect(responses.filter((r) => r.status === 200 || r.status === 201)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(9);
      expect(await openBlocks()).toHaveLength(1);
      expect(await events()).toHaveLength(1);
    });

    it('o banco recusa um segundo bloqueio aberto no mesmo ambiente', async () => {
      const data = {
        environmentId: environment.id,
        userId: teams.a.member.id,
        reason: 'other' as const,
        description: 'x',
      };
      await prisma.block.create({ data });
      // O índice único parcial, e não uma chave estrangeira ou outro erro qualquer.
      await expect(prisma.block.create({ data })).rejects.toThrow(
        /blocks_one_open_per_environment|Unique constraint/,
      );
    });

    it('outra equipe e ambiente inexistente: 404', async () => {
      expect(await block({}, teams.b.member)).toMatchObject({ status: 404 });
      expectError(await block({}, teams.a.member, 'nao-existe'), 404, 'NOT_FOUND');
      expect(await openBlocks()).toHaveLength(0);
    });
  });

  describe('com o ambiente bloqueado', () => {
    it('reservar e liberar são recusados com 409', async () => {
      await ok(await block());
      expectError(await reserve(), 409, 'STATE_CHANGED');

      // Mesmo com uma reserva por baixo, quem a criou (ou um admin) não a libera enquanto bloqueado.
      const other = await prisma.environment.create({
        data: { projectId: teams.a.project.id, name: 'Beta', slug: 'beta', type: 'internal' },
      });
      await prisma.reservation.create({
        data: { environmentId: other.id, userId: teams.a.member.id, expiresAt: null },
      });
      await ok(await block({}, teams.a.member, 'beta'));
      const [, beta] = await board();
      expect(beta?.status).toBe('bloqueado');
      expectError(await release(beta as EnvironmentView), 409, 'STATE_CHANGED');
      expect(await prisma.reservation.count({ where: { endedAt: null } })).toBe(1);

      await prisma.environment.update({ where: { id: other.id }, data: { usage: 'in_use' } });
      expectError(await release(beta as EnvironmentView), 409, 'STATE_CHANGED');
    });

    it('não arquiva: 409 CONFLICT', async () => {
      await ok(await block());
      const response = await send(teams.a.admin, 'post', path('archive'));

      expectError(response, 409, 'CONFLICT');
      expect((await row()).archivedAt).toBeNull();
    });

    it('a edição dos dados continua valendo', async () => {
      const view = await ok(await block());
      const response = await send(teams.a.member, 'patch', path('details'), {
        version: view.version,
        usage: 'in_use',
        ticket: { key: 'ACME-2', title: null, status: null },
        // Livre para em uso exige Dev (história 21).
        devName: 'Dev Acme',
        qaName: null,
        services: [],
      });
      expect(response.status).toBe(200);
      expect(environmentViewSchema.parse(response.body)).toMatchObject({
        status: 'bloqueado',
        usage: 'in_use',
      });
    });
  });

  describe('desbloquear', () => {
    it('volta a livre e registra o evento', async () => {
      const blocked = await ok(await block());
      clockNow = new Date('2026-12-07T13:00:00.000Z');

      const view = await ok(await unblock({ expectedBlockId: blocked.block?.id }, teams.a.admin));

      // Livre de novo: "desde" volta a ser o do uso, que o bloqueio não mexeu.
      expect(view).toMatchObject({
        status: 'livre',
        block: null,
        statusSince: (await row()).usageSince.toISOString(),
      });
      const [, event, ...others] = await events();
      expect(others).toHaveLength(0);
      expect(event).toMatchObject({
        type: 'unblocked',
        actorId: teams.a.admin.id,
        occurredAt: new Date('2026-12-07T13:00:00.000Z'),
      });
      expect(await prisma.block.findFirstOrThrow()).toMatchObject({
        endedAt: new Date('2026-12-07T13:00:00.000Z'),
        endedById: teams.a.admin.id,
      });
      // Pode bloquear de novo: o bloqueio anterior não conta mais.
      await ok(await block());
    });

    it('volta a em uso, com o ticket e as pessoas como estavam', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { usage: 'in_use', ticketKey: 'ACME-1', devName: 'Caio' },
      });
      const blocked = await ok(await block());
      const view = await ok(await unblock({ expectedBlockId: blocked.block?.id }));
      expect(view).toMatchObject({
        status: 'uso',
        ticket: { key: 'ACME-1' },
        dev: { name: 'Caio' },
      });
    });

    it('volta a reservado quando a reserva ainda vale', async () => {
      const reserved = await ok(await reserve(teams.a.member, 'D1'));
      const blocked = await ok(await block());
      clockNow = new Date('2026-12-07T14:00:00.000Z');

      const view = await ok(await unblock({ expectedBlockId: blocked.block?.id }));
      expect(view).toMatchObject({
        status: 'reservado',
        reservation: { id: reserved.reservation?.id },
        statusSince: NOW.toISOString(),
      });
    });

    it('a reserva que venceu durante o bloqueio é encerrada, e volta a livre', async () => {
      const reserved = await ok(await reserve(teams.a.member, 'H4'));
      const blocked = await ok(await block());
      clockNow = new Date('2026-12-07T20:00:00.000Z');

      // Enquanto bloqueado, o status continua bloqueado; a reserva é encerrada na leitura.
      const [during] = await board();
      expect(during).toMatchObject({ status: 'bloqueado', reservation: null });

      const view = await ok(await unblock({ expectedBlockId: blocked.block?.id }));
      expect(view).toMatchObject({ status: 'livre', reservation: null });
      const expired = (await events()).filter((event) => event.type === 'expired');
      expect(expired).toHaveLength(1);
      expect(expired[0]).toMatchObject({
        occurredAt: new Date('2026-12-07T16:00:00.000Z'),
        data: { reservedById: reserved.reservation?.by.userId },
      });
    });

    it('um bloqueio antigo ou já desfeito: 409 STATE_CHANGED, sem evento', async () => {
      const blocked = await ok(await block());
      await ok(await unblock({ expectedBlockId: blocked.block?.id }));

      expectError(await unblock({ expectedBlockId: blocked.block?.id }), 409, 'STATE_CHANGED');
      expect(await events()).toHaveLength(2);

      const second = await ok(await block());
      expectError(await unblock({ expectedBlockId: blocked.block?.id }), 409, 'STATE_CHANGED');
      expect((await board())[0]?.status).toBe('bloqueado');
      expect(second.block?.id).not.toBe(blocked.block?.id);
    });

    it('dois desbloqueios ao mesmo tempo: um vale', async () => {
      const blocked = await ok(await block());
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => unblock({ expectedBlockId: blocked.block?.id })),
      );
      expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(4);
      expect((await events()).filter((event) => event.type === 'unblocked')).toHaveLength(1);
    });

    it('recusa corpo inválido com 400', async () => {
      await ok(await block());
      expectError(await unblock({}), 400, 'VALIDATION');
      expectError(await unblock({ expectedBlockId: 'x' }), 400, 'VALIDATION');
    });

    it('outra equipe: 404, e o bloqueio fica', async () => {
      const blocked = await ok(await block());
      expect(await unblock({ expectedBlockId: blocked.block?.id }, teams.b.member)).toMatchObject({
        status: 404,
      });
      expect(await openBlocks()).toHaveLength(1);
    });
  });
});
