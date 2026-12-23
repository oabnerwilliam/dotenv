import {
  apiErrorSchema,
  boardSchema,
  DISMISS_FORBIDDEN,
  environmentViewSchema,
  ingestTokenCreatedSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const LATER = new Date('2026-12-23T13:00:00.000Z');
const DEPLOY = '2026-12-23T12:30:00.000Z';
const NEWER = '2026-12-23T12:45:00.000Z';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];

describe('deploy em ambiente reservado', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let clockNow = NOW;
  let token: string;
  let environment: { id: string; slug: string };
  let web: { id: string };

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
    web = await prisma.service.create({
      data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
    });
    const response = await send(teams.a.admin, 'post', `${project()}/pipeline-notice/token`, {
      replace: true,
    });
    token = ingestTokenCreatedSchema.parse(response.body).token;
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const project = () => `/projects/${teams.a.project.slug}`;
  const path = (action: string) => `${project()}/environments/${environment.slug}/${action}`;

  async function reserve(ticketKey: string | null = 'ACME-1', duration = 'D1') {
    const response = await send(teams.a.member, 'post', path('reservation'), {
      duration,
      ticketKey,
      ticketTitle: null,
      note: null,
    });
    expect(response.status).toBe(201);
    return environmentViewSchema.parse(response.body);
  }

  async function deploy(deployedAt = DEPLOY, branch = 'feat/ACME-2-frete', service = 'web') {
    const response = await request(app.getHttpServer())
      .post('/ingest/deploys')
      .set('Authorization', `Bearer ${token}`)
      .send({ environment: 'Atlas', service, branch, deployedAt });
    expect(response.status).toBe(202);
  }

  async function board() {
    const response = await send(teams.a.member, 'get', `${project()}/board`);
    expect(response.status).toBe(200);
    return boardSchema.parse(response.body).environments[0]!;
  }

  const dismiss = (body: object, person: Person = teams.a.member) =>
    send(person, 'post', path('deploy-notice/dismiss'), body);
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });
  const events = () => prisma.event.findMany({ orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] });
  const dismissals = () => prisma.event.findMany({ where: { type: 'deploy_notice_dismissed' } });

  function expectError(response: request.Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(apiErrorSchema.parse(response.body)).toMatchObject({ code });
  }

  /** Reservado, com um deploy depois do início da reserva. */
  async function withNotice() {
    const view = await reserve();
    clockNow = LATER;
    await deploy();
    return { reservationId: view.reservation!.id };
  }

  describe('aviso na leitura', () => {
    it('deploy depois do início da reserva: avisa e o status continua reservado', async () => {
      await withNotice();

      expect(await board()).toMatchObject({ status: 'reservado', reservedDeployAt: DEPLOY });
    });

    it('deploy anterior à reserva: sem aviso', async () => {
      await deploy('2026-12-23T11:00:00.000Z');
      // O deploy marcou "em uso"; o teste só quer o deploy antigo num ambiente depois reservado.
      await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'free' } });
      await reserve();

      expect(await board()).toMatchObject({ status: 'reservado', reservedDeployAt: null });
    });

    it('bloqueado com reserva por baixo não avisa; desbloqueado, o aviso aparece', async () => {
      await withNotice();
      const blocked = await send(teams.a.member, 'post', path('block'), {
        reason: 'db_migration',
        description: 'Migração em andamento',
        forecast: null,
      });
      const blockId = environmentViewSchema.parse(blocked.body).block!.id;

      expect(await board()).toMatchObject({ status: 'bloqueado', reservedDeployAt: null });

      await send(teams.a.member, 'post', path('unblock'), { expectedBlockId: blockId });
      expect(await board()).toMatchObject({ status: 'reservado', reservedDeployAt: DEPLOY });
    });
  });

  describe('"Foi engano"', () => {
    it.each(['member', 'admin'] as const)('%s dispensa: some, sem subir a versão', async (role) => {
      const { reservationId } = await withNotice();
      const { version } = await row();
      const person = teams.a[role];

      const response = await dismiss(
        { expectedReservationId: reservationId, deployAt: DEPLOY },
        person,
      );

      expect(response.status).toBe(200);
      expect(environmentViewSchema.parse(response.body)).toMatchObject({
        status: 'reservado',
        reservedDeployAt: null,
        version,
      });
      expect((await board()).reservedDeployAt).toBeNull();
      expect((await dismissals())[0]).toMatchObject({ actorId: person.id, occurredAt: LATER });
    });

    it('um deploy novo traz o aviso de volta', async () => {
      const { reservationId } = await withNotice();
      await dismiss({ expectedReservationId: reservationId, deployAt: DEPLOY });

      await deploy(NEWER);

      expect((await board()).reservedDeployAt).toBe(NEWER);
    });

    it('outro membro: 403 e nada muda', async () => {
      const { reservationId } = await withNotice();
      const other = await prisma.user.create({
        data: { supabaseId: crypto.randomUUID(), email: 'outro@acme.example', name: 'Outro' },
      });
      await prisma.membership.create({
        data: { teamId: teams.a.team.id, userId: other.id, role: 'member' },
      });

      const response = await dismiss(
        { expectedReservationId: reservationId, deployAt: DEPLOY },
        other,
      );

      expectError(response, 403, 'FORBIDDEN');
      expect(apiErrorSchema.parse(response.body).message).toBe(DISMISS_FORBIDDEN);
      expect((await board()).reservedDeployAt).toBe(DEPLOY);
      expect(await dismissals()).toHaveLength(0);
    });

    it('deploy mais novo que a pessoa não viu, ou outra reserva: 409 e o aviso continua', async () => {
      const { reservationId } = await withNotice();
      await deploy(NEWER);

      expectError(
        await dismiss({ expectedReservationId: reservationId, deployAt: DEPLOY }),
        409,
        'STATE_CHANGED',
      );
      expectError(
        await dismiss({ expectedReservationId: crypto.randomUUID(), deployAt: NEWER }),
        409,
        'STATE_CHANGED',
      );
      expect((await board()).reservedDeployAt).toBe(NEWER);
      expect(await dismissals()).toHaveLength(0);
    });

    it('sem aviso (já dispensado) ou fora de reservado: 409', async () => {
      const { reservationId } = await withNotice();
      const body = { expectedReservationId: reservationId, deployAt: DEPLOY };
      await dismiss(body);

      expectError(await dismiss(body), 409, 'STATE_CHANGED');
      expect(await dismissals()).toHaveLength(1);

      await deploy(NEWER);
      await send(teams.a.member, 'post', path('release'), {
        expectedReservationId: reservationId,
        version: (await row()).version,
        note: null,
      });
      expectError(await dismiss({ ...body, deployAt: NEWER }), 409, 'STATE_CHANGED');
    });

    it('outra equipe: 404', async () => {
      const { reservationId } = await withNotice();

      const response = await dismiss(
        { expectedReservationId: reservationId, deployAt: DEPLOY },
        teams.b.admin,
      );

      expect(response.status).toBe(404);
      expect((await board()).reservedDeployAt).toBe(DEPLOY);
    });

    it('o Histórico mostra a dispensa', async () => {
      const { reservationId } = await withNotice();
      await dismiss({ expectedReservationId: reservationId, deployAt: DEPLOY });

      const response = await send(
        teams.a.member,
        'get',
        `${project()}/events?type=deploy_notice_dismissed`,
      );

      expect(response.status).toBe(200);
      expect(response.body.items).toMatchObject([
        { type: 'deploy_notice_dismissed', actor: { name: teams.a.member.name } },
      ]);
      expect((await events()).map((event) => event.type)).toContain('deploy_notice_dismissed');
    });
  });
});
