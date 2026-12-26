import {
  apiErrorSchema,
  boardSchema,
  DISMISS_FORBIDDEN,
  environmentViewSchema,
  ingestTokenCreatedSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProviderRegistry } from '../src/adapters/registry';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import {
  OBSERVATION_FIELDS,
  ObservationApplier,
} from '../src/pipeline-notice/observation-applier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { fakeProviders } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const LATER = new Date('2026-12-23T13:00:00.000Z');
const DEPLOY = '2026-12-23T12:30:00.000Z';
const NEWER = '2026-12-23T12:45:00.000Z';
// A reserva de 4 horas feita em `NOW` vence aqui.
const EXPIRES = new Date('2026-12-23T16:00:00.000Z');
const AFTER = new Date('2026-12-23T17:00:00.000Z');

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
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    environment = await prisma.environment.create({
      data: { projectId: teams.a.project.id, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
    await prisma.service.create({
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

  describe('ticket e vencimento', () => {
    const service = () =>
      prisma.environmentService.findFirstOrThrow({ where: { environmentId: environment.id } });
    const reservation = () => prisma.reservation.findFirstOrThrow();
    const expiredEvent = () => prisma.event.findFirstOrThrow({ where: { type: 'expired' } });
    const setPeople = () =>
      prisma.environment.update({
        where: { id: environment.id },
        data: { devName: 'Ana', qaName: 'Bia' },
      });

    /** Reservado por 4 horas sem ticket, com Dev e QA. */
    async function reservedNoTicket() {
      const view = await reserve(null, 'H4');
      await setPeople();
      return view;
    }

    it('o deploy em reservado muda branch e data, e não preenche o ticket', async () => {
      await reserve(null);
      clockNow = LATER;
      await deploy();

      expect(await service()).toMatchObject({
        branch: 'feat/ACME-2-frete',
        deployedAt: new Date(DEPLOY),
      });
      expect(await board()).toMatchObject({ status: 'reservado', ticket: null });
    });

    it('bloqueado com reserva por baixo também não recebe o ticket pela branch', async () => {
      await reserve(null);
      await send(teams.a.member, 'post', path('block'), {
        reason: 'db_migration',
        description: 'Migração em andamento',
        forecast: null,
      });
      clockNow = LATER;
      await deploy();

      expect((await row()).ticketKey).toBeNull();
    });

    it('vence com aviso sem resposta: fica "em uso", com ticket das branches, Dev e QA', async () => {
      await reservedNoTicket();
      clockNow = LATER;
      await deploy();
      const { version } = await row();
      clockNow = AFTER;

      expect(await board()).toMatchObject({
        status: 'uso',
        statusSince: EXPIRES.toISOString(),
        ticket: { key: 'ACME-2', origin: 'pipeline' },
        dev: { name: 'Ana' },
        qa: { name: 'Bia' },
        reservation: null,
        reservedDeployAt: null,
        version: version + 1,
      });
      expect(await row()).toMatchObject({ usage: 'in_use', usageOrigin: 'pipeline' });
      expect(await reservation()).toMatchObject({ endedAt: EXPIRES, endReason: 'expired' });
      expect(await expiredEvent()).toMatchObject({
        occurredAt: EXPIRES,
        data: { outcome: 'in_use', ticketKey: 'ACME-2' },
      });
    });

    it('com o ticket pela branch desligado, o vencimento deixa "em uso" sem ticket', async () => {
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { autoFillTicket: false },
      });
      await reservedNoTicket();
      clockNow = LATER;
      await deploy();
      clockNow = AFTER;

      expect(await board()).toMatchObject({ status: 'uso', ticket: null, dev: { name: 'Ana' } });
      expect((await expiredEvent()).data).toMatchObject({ outcome: 'in_use' });
      expect((await expiredEvent()).data).not.toHaveProperty('ticketKey');
    });

    it('o ticket já informado não é trocado, e o evento não o cita', async () => {
      await reserve('ACME-1', 'H4');
      clockNow = LATER;
      await deploy();
      clockNow = AFTER;

      expect((await board()).ticket).toMatchObject({ key: 'ACME-1' });
      expect((await expiredEvent()).data).toMatchObject({ outcome: 'in_use' });
      expect((await expiredEvent()).data).not.toHaveProperty('ticketKey');
    });

    it.each([
      ['sem deploy', async () => {}],
      ['só com deploy da base', async () => deploy(DEPLOY, 'main')],
      [
        'com o aviso dispensado e sem deploy novo',
        async (reservationId: string) => {
          await deploy();
          await dismiss({ expectedReservationId: reservationId, deployAt: DEPLOY });
        },
      ],
    ])('vence %s: volta a livre e limpa', async (_, arrange) => {
      const view = await reserve('ACME-1', 'H4');
      await setPeople();
      clockNow = LATER;
      await arrange(view.reservation!.id);
      clockNow = AFTER;

      expect(await board()).toMatchObject({ status: 'livre', ticket: null, dev: null, qa: null });
      expect((await expiredEvent()).data).toMatchObject({ outcome: 'free' });
    });

    it('com o gerenciador ligado, o ticket preenchido o segue e é consultado já', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      await reservedNoTicket();
      clockNow = LATER;
      await deploy();
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { ticketsTriedAt: LATER },
      });
      clockNow = AFTER;

      expect((await board()).ticket).toMatchObject({ key: 'ACME-2', origin: 'tracker' });
      const saved = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
      expect(saved.ticketsTriedAt).toBeNull();
    });

    it('vence bloqueado: fica "em uso" por baixo do bloqueio', async () => {
      await reservedNoTicket();
      clockNow = LATER;
      await deploy();
      await send(teams.a.member, 'post', path('block'), {
        reason: 'db_migration',
        description: 'Migração em andamento',
        forecast: null,
      });
      clockNow = AFTER;

      expect(await board()).toMatchObject({ status: 'bloqueado', usage: 'in_use' });
      expect((await row()).devName).toBe('Ana');
    });

    it('deploy depois do vencimento, com a reserva ainda aberta no banco: "em uso" e continua assim', async () => {
      await reserve('ACME-1', 'H4');
      clockNow = AFTER;
      await deploy('2026-12-23T16:30:00.000Z');

      expect((await reservation()).endReason).toBe('expired');
      expect(await board()).toMatchObject({ status: 'uso', ticket: { key: 'ACME-2' } });
      expect((await board()).status).toBe('uso');
    });

    // O serviço só guarda o último deploy: o de depois do prazo não pode apagar o que foi feito
    // durante a reserva antes de o vencimento olhar.
    it.each([
      ['de feature', 'feat/ACME-3-cep'],
      ['da base', 'main'],
    ])(
      'vence sem ninguém abrir e chega um deploy %s no mesmo serviço: "em uso" com os dados',
      async (_, branch) => {
        await reservedNoTicket();
        clockNow = LATER;
        await deploy();
        clockNow = AFTER;

        await deploy('2026-12-23T16:30:00.000Z', branch);

        expect(await board()).toMatchObject({
          status: 'uso',
          statusSince: EXPIRES.toISOString(),
          ticket: { key: 'ACME-2' },
          dev: { name: 'Ana' },
          qa: { name: 'Bia' },
        });
        expect((await service()).branch).toBe(branch);
        expect((await expiredEvent()).data).toMatchObject({
          outcome: 'in_use',
          ticketKey: 'ACME-2',
        });
      },
    );

    it('na mesma rodada, o deploy de antes do prazo conta mesmo com um de depois', async () => {
      await reservedNoTicket();
      clockNow = AFTER;
      const { id: serviceId } = await prisma.service.findFirstOrThrow();
      const observations = await prisma.deployObservation.createManyAndReturn({
        data: [
          ['feat/ACME-2-frete', '2026-12-23T15:00:00.000Z'],
          ['main', '2026-12-23T16:30:00.000Z'],
        ].map(([branch, deployedAt]) => ({
          teamId: teams.a.team.id,
          projectId: teams.a.project.id,
          environmentId: environment.id,
          serviceId,
          environmentName: 'Atlas',
          serviceName: 'web',
          branch: branch!,
          deployedAt: new Date(deployedAt!),
          source: 'code' as const,
          dedupeKey: `teste:${deployedAt}`,
        })),
        select: OBSERVATION_FIELDS,
      });

      await prisma.$transaction((tx) =>
        app.get(ObservationApplier).apply(tx, teams.a.project.id, observations, AFTER),
      );

      expect(await board()).toMatchObject({
        status: 'uso',
        ticket: { key: 'ACME-2' },
        dev: { name: 'Ana' },
      });
    });

    it('a base por cima da feature, no mesmo serviço e antes do prazo, tira o aviso', async () => {
      await reservedNoTicket();
      clockNow = LATER;
      await deploy();

      await deploy(NEWER, 'main');

      expect((await board()).reservedDeployAt).toBeNull();
      clockNow = AFTER;
      expect(await board()).toMatchObject({ status: 'livre', dev: null });
    });

    it('deploy antes do vencimento, aplicado depois do prazo: "em uso" com os dados', async () => {
      await reservedNoTicket();
      clockNow = AFTER;
      await deploy('2026-12-23T15:00:00.000Z');

      expect(await board()).toMatchObject({
        status: 'uso',
        statusSince: EXPIRES.toISOString(),
        ticket: { key: 'ACME-2' },
        dev: { name: 'Ana' },
        qa: { name: 'Bia' },
      });
    });
  });
});
