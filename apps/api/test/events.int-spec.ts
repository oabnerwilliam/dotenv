import type { INestApplication } from '@nestjs/common';
import { EventsService } from '../src/events/events.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const WHEN = new Date('2026-11-28T09:30:00.000Z');

describe('registro de eventos', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let events: EventsService;
  let base: { projectId: string; environmentId: string; actorId: string };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    events = app.get(EventsService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    const { a } = await createTwoTeams(prisma);
    const environment = await prisma.environment.create({
      data: { projectId: a.project.id, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
    base = { projectId: a.project.id, environmentId: environment.id, actorId: a.member.id };
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const rows = () => prisma.event.findMany({ orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] });

  const record = (extra: Partial<Parameters<EventsService['record']>[1]> = {}) =>
    prisma.$transaction((tx) =>
      events.record(tx, {
        ...base,
        data: { type: 'environment_created' },
        occurredAt: WHEN,
        ...extra,
      }),
    );

  it('record grava tipo, autor, origem manual e horário', async () => {
    await record();

    await expect(rows()).resolves.toEqual([
      {
        id: expect.any(String),
        ...base,
        type: 'environment_created',
        // O tipo tem coluna própria: não se repete nos dados.
        data: {},
        origin: 'manual',
        occurredAt: WHEN,
        dedupeKey: null,
      },
    ]);
  });

  it('aceita evento sem autor', async () => {
    await record({ actorId: null });

    await expect(rows()).resolves.toMatchObject([{ actorId: null }]);
  });

  it('sem dedupeKey, cada chamada grava um evento', async () => {
    await record();
    await record();

    await expect(prisma.event.count()).resolves.toBe(2);
  });

  it('a mesma dedupeKey não duplica nem aborta a transação', async () => {
    await record({ dedupeKey: 'expirou-1' });

    // No Postgres, um erro dentro da transação faz tudo o que vem depois falhar: a gravação
    // seguinte prova que a repetição não gerou erro nenhum.
    await prisma.$transaction(async (tx) => {
      const input = { ...base, occurredAt: WHEN };
      await events.record(tx, {
        ...input,
        data: { type: 'environment_created' },
        dedupeKey: 'expirou-1',
      });
      await events.record(tx, { ...input, data: { type: 'environment_archived' } });
    });

    await expect(prisma.event.count({ where: { dedupeKey: 'expirou-1' } })).resolves.toBe(1);
    await expect(prisma.event.count({ where: { type: 'environment_archived' } })).resolves.toBe(1);
    await expect(prisma.event.count()).resolves.toBe(2);
  });

  it('some junto com a transação que falha', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await events.record(tx, {
          ...base,
          data: { type: 'environment_created' },
          occurredAt: WHEN,
        });
        throw new Error('falha depois do evento');
      }),
    ).rejects.toThrow('falha depois do evento');

    await expect(prisma.event.count()).resolves.toBe(0);
  });
});
