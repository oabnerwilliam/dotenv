import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import { ExpirationService } from '../src/environments/expiration.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const T0 = new Date('2026-12-07T12:00:00.000Z');
const EXPIRES = new Date('2026-12-07T16:00:00.000Z');

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('expiração de reservas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let expiration: ExpirationService;
  let teams: Teams;
  let clockNow = T0;
  let environment: { id: string };
  let reservationId: string;

  beforeAll(async () => {
    const auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(CLOCK)
        .useValue({ now: () => clockNow }),
    );
    prisma = app.get(PrismaService);
    expiration = app.get(ExpirationService);
  });

  beforeEach(async () => {
    clockNow = T0;
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    const service = await prisma.service.create({
      data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
    });
    environment = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'Atlas',
        slug: 'atlas',
        type: 'internal',
        usage: 'in_use',
        ticketKey: 'ACME-1',
        ticketTitle: 'Frete',
        devName: 'Ana',
        qaName: 'Bia',
        version: 3,
      },
    });
    await prisma.environmentService.create({
      data: { environmentId: environment.id, serviceId: service.id, branch: 'feat/frete' },
    });
    reservationId = (
      await prisma.reservation.create({
        data: { environmentId: environment.id, userId: teams.a.member.id, expiresAt: EXPIRES },
      })
    ).id;
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const scope = () => ({ projectId: teams.a.project.id });
  const events = () => prisma.event.findMany();
  const reservation = () => prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } });
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });

  it('antes do vencimento não muda nada', async () => {
    clockNow = new Date(EXPIRES.getTime() - 1);
    await expiration.expireDue(scope());

    expect((await reservation()).endedAt).toBeNull();
    expect(await events()).toHaveLength(0);
  });

  it('vence no instante exato: encerra, limpa os campos e grava um evento datado no vencimento', async () => {
    clockNow = EXPIRES;
    await expiration.expireDue(scope());

    expect(await reservation()).toMatchObject({ endedAt: EXPIRES, endReason: 'expired' });
    expect(await row()).toMatchObject({
      usage: 'free',
      usageSince: EXPIRES,
      ticketKey: null,
      ticketTitle: null,
      devName: null,
      qaName: null,
      version: 4,
    });
    // As branches ficam.
    expect(await prisma.environmentService.findMany()).toMatchObject([{ branch: 'feat/frete' }]);

    const [event, ...others] = await events();
    expect(others).toHaveLength(0);
    expect(event).toMatchObject({
      type: 'expired',
      actorId: null,
      occurredAt: EXPIRES,
      dedupeKey: `expire:${reservationId}`,
      data: {
        reservedById: teams.a.member.id,
        reservedByName: teams.a.member.name,
        outcome: 'free',
      },
    });
  });

  it('chamadas concorrentes geram um só evento e uma só versão', async () => {
    clockNow = new Date(EXPIRES.getTime() + 60_000);
    await Promise.all(Array.from({ length: 5 }, () => expiration.expireDue(scope())));

    expect(await events()).toHaveLength(1);
    expect((await row()).version).toBe(4);
  });

  it('reserva "até liberar" nunca vence', async () => {
    await prisma.reservation.update({ where: { id: reservationId }, data: { expiresAt: null } });
    clockNow = new Date('2030-01-01T00:00:00.000Z');
    await expiration.expireDue(scope());

    expect((await reservation()).endedAt).toBeNull();
  });

  it('só olha o ambiente pedido quando ele é informado', async () => {
    const other = await prisma.environment.create({
      data: { projectId: teams.a.project.id, name: 'Vega', slug: 'vega', type: 'internal' },
    });
    const otherReservation = await prisma.reservation.create({
      data: { environmentId: other.id, userId: teams.a.admin.id, expiresAt: EXPIRES },
    });
    clockNow = EXPIRES;
    await expiration.expireDue({ ...scope(), environmentId: other.id });

    expect((await reservation()).endedAt).toBeNull();
    expect(
      (await prisma.reservation.findUniqueOrThrow({ where: { id: otherReservation.id } })).endedAt,
    ).toEqual(EXPIRES);
  });

  it('não mexe em reservas de outro projeto', async () => {
    clockNow = EXPIRES;
    await expiration.expireDue({ projectId: teams.b.project.id });

    expect((await reservation()).endedAt).toBeNull();
  });
});
