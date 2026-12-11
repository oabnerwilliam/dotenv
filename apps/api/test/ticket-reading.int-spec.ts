// Leitura dos tickets na tela de Configurações: o estado da consulta periódica (história 11) e o
// "Atualizar agora" (só admin). Um estado por projeto.
import { apiErrorSchema, ticketReadingSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TicketSyncService } from '../src/tickets/ticket-sync.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeProviders, fakeStatuses, fakeTicket, fakeTickets } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const START = new Date('2026-12-10T12:00:00.000Z');
const MINUTE = 60_000;

describe('leitura dos tickets na tela', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let sync: TicketSyncService;
  let teams: Teams;
  let now = START;
  const clock: Clock = { now: () => now };
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeAll(async () => {
    process.env.TRACKER_SYNC_INTERVAL_SECONDS = '300';
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(createIdentityStub())
        .overrideProvider(ProviderRegistry)
        .useValue(new ProviderRegistry(fakeProviders))
        .overrideProvider(BASE_URL_RESOLVER)
        .useValue(async () => ['203.0.113.10'])
        .overrideProvider(CLOCK)
        .useValue(clock),
    );
    prisma = app.get(PrismaService);
    sync = app.get(TicketSyncService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    now = START;
    fakeTickets.reset();
    fakeStatuses.reset();
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Corrigir o relatório') };
  });

  afterAll(async () => {
    process.env.TRACKER_SYNC_INTERVAL_SECONDS = '0';
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const slug = () => teams.a.project.slug;
  const view = (person: { supabaseId: string }, project = slug()) =>
    send(person, 'get', `/projects/${project}/ticket-reading`);
  const refresh = (person: { supabaseId: string }, project = slug()) =>
    send(person, 'post', `/projects/${project}/ticket-reading/refresh`);

  function environment(
    name: string,
    ticketKey: string | null,
    extra: { origin?: 'tracker' | 'manual'; archived?: boolean; projectId?: string } = {},
  ) {
    return prisma.environment.create({
      data: {
        projectId: extra.projectId ?? teams.a.project.id,
        name,
        slug: name,
        type: 'internal',
        ticketKey,
        ticketTitle: 'Título antigo',
        ticketStatus: 'A fazer',
        ticketOrigin: extra.origin ?? 'tracker',
        archivedAt: extra.archived ? START : null,
      },
    });
  }

  describe('o estado', () => {
    it('sem conexão de tarefas: indisponível', async () => {
      const res = await view(teams.a.member);
      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body)).toEqual({
        available: false,
        connectionName: null,
        ticketCount: 0,
        status: 'pending',
        reason: null,
        readAt: null,
      });
    });

    it('conexão de uma plataforma sem leitura: indisponível', async () => {
      const connectionId = await connectTracker(send, teams.a.admin, slug());
      await prisma.connection.update({
        where: { id: connectionId },
        data: { provider: 'falsa_sem_adaptador' },
      });
      await environment('atlas', 'TAREFA-1');
      const reading = ticketReadingSchema.parse((await view(teams.a.member)).body);
      expect(reading).toMatchObject({ available: false, connectionName: null, ticketCount: 0 });
    });

    it('com conexão e ainda sem rodada: aguardando a primeira leitura', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toEqual({
        available: true,
        connectionName: 'Tarefas da equipe',
        ticketCount: 1,
        status: 'pending',
        reason: null,
        readAt: null,
      });
    });

    it('depois de uma rodada que deu certo: lido, com a hora da tentativa', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await sync.readDue();
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toEqual({
        available: true,
        connectionName: 'Tarefas da equipe',
        ticketCount: 1,
        status: 'ok',
        reason: null,
        readAt: START.toISOString(),
      });
    });

    it.each([
      ['invalido', 'invalid_credential'],
      ['sem-acesso', 'no_access'],
      ['limite', 'rate_limited'],
    ])('token "%s": falhou, com o motivo %s', async (token, reason) => {
      await connectTracker(send, teams.a.admin, slug(), token);
      await environment('atlas', 'TAREFA-1');
      await sync.readDue();
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toMatchObject({
        status: 'error',
        reason,
        readAt: START.toISOString(),
      });
    });

    it('plataforma fora do ar: falhou, "unavailable"', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      fakeTickets.down = true;
      await sync.readDue();
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toMatchObject({
        status: 'error',
        reason: 'unavailable',
      });
    });

    it('trocar a conexão de tarefas zera o estado: a falha da conexão antiga não vale para a nova', async () => {
      await connectTracker(send, teams.a.admin, slug(), 'invalido');
      await environment('atlas', 'TAREFA-1');
      await sync.readDue();
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body).status).toBe('error');

      const created = await send(teams.a.admin, 'post', '/connections', {
        kind: 'tracker',
        provider: 'falsa_tarefas',
        name: 'Outra de tarefas',
        baseUrl: 'https://tarefas.acme.example',
        token: 'valido',
      });
      await send(teams.a.admin, 'put', `/projects/${slug()}/connections`, {
        codeConnectionId: null,
        trackerConnectionId: created.body.id,
      });

      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toMatchObject({
        connectionName: 'Outra de tarefas',
        status: 'pending',
        reason: null,
        readAt: null,
      });
      // E "Atualizar agora" lê já, sem esperar os 30 s da conexão antiga.
      advance(5_000);
      const res = await refresh(teams.a.admin);
      expect(ticketReadingSchema.parse(res.body)).toMatchObject({ status: 'ok' });
    });

    it('escolher de novo a mesma conexão não zera o estado', async () => {
      const id = await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await sync.readDue();
      await send(teams.a.admin, 'put', `/projects/${slug()}/connections`, {
        codeConnectionId: null,
        trackerConnectionId: id,
      });
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body).status).toBe('ok');
    });

    it('a rodada seguinte que dá certo apaga a falha', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      fakeTickets.down = true;
      await sync.readDue();
      fakeTickets.down = false;
      advance(6 * MINUTE);
      await sync.readDue();
      expect(ticketReadingSchema.parse((await view(teams.a.member)).body)).toMatchObject({
        status: 'ok',
        reason: null,
        readAt: now.toISOString(),
      });
    });

    it('conta só as chaves distintas de ambientes ativos ligados ao gerenciador', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await environment('vega', 'TAREFA-1'); // mesma chave: conta uma vez
      await environment('lyra', 'TAREFA-2');
      await environment('hydra', 'TAREFA-3', { origin: 'manual' }); // manual: não segue o gerenciador
      await environment('zeus', 'TAREFA-4', { archived: true }); // arquivado
      await environment('apolo', null); // sem ticket
      const reading = ticketReadingSchema.parse((await view(teams.a.member)).body);
      expect(reading.ticketCount).toBe(2);
    });

    it('não mostra nem conta o que é de outra equipe, e projeto alheio é 404', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await environment('vega', 'TAREFA-9', { projectId: teams.b.project.id });

      const own = ticketReadingSchema.parse((await view(teams.a.member)).body);
      expect(own.ticketCount).toBe(1);
      const other = ticketReadingSchema.parse(
        (await view(teams.b.member, teams.b.project.slug)).body,
      );
      expect(other).toMatchObject({ available: false, ticketCount: 0 });

      const foreign = await view(teams.b.member, slug());
      expect(foreign.status).toBe(404);
      expect(apiErrorSchema.parse(foreign.body).code).toBe('NOT_FOUND');
    });
  });

  describe('"Atualizar agora"', () => {
    it('o admin lê já, e a resposta é o estado', async () => {
      await connectTracker(send, teams.a.admin, slug());
      const env = await environment('atlas', 'TAREFA-1');

      const res = await refresh(teams.a.admin);

      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body)).toMatchObject({
        status: 'ok',
        ticketCount: 1,
        readAt: START.toISOString(),
      });
      const after = await prisma.environment.findUniqueOrThrow({ where: { id: env.id } });
      expect(after.ticketTitle).toBe('Corrigir o relatório');
    });

    it('a falha da plataforma volta como erro no estado, não como erro da rota', async () => {
      await connectTracker(send, teams.a.admin, slug(), 'invalido');
      await environment('atlas', 'TAREFA-1');
      const res = await refresh(teams.a.admin);
      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body)).toMatchObject({
        status: 'error',
        reason: 'invalid_credential',
      });
    });

    it('não consulta de novo antes de 30 segundos da última tentativa', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await refresh(teams.a.admin);
      expect(fakeTickets.reads).toHaveLength(1);

      advance(10_000);
      const early = await refresh(teams.a.admin);
      expect(early.status).toBe(200);
      expect(ticketReadingSchema.parse(early.body).readAt).toBe(START.toISOString());
      expect(fakeTickets.reads).toHaveLength(1);

      advance(25_000);
      await refresh(teams.a.admin);
      expect(fakeTickets.reads).toHaveLength(2);
    });

    it('sem ambientes ligados não chama a plataforma', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1', { origin: 'manual' });
      const res = await refresh(teams.a.admin);
      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body)).toMatchObject({ ticketCount: 0 });
      expect(fakeTickets.reads).toHaveLength(0);
      expect(fakeStatuses.calls).toHaveLength(0);
    });

    it('sem conexão de tarefas devolve o estado indisponível, sem consultar', async () => {
      await environment('atlas', 'TAREFA-1');
      const res = await refresh(teams.a.admin);
      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body).available).toBe(false);
      expect(fakeTickets.reads).toHaveLength(0);
    });

    it('se outra instância já está lendo, devolve o estado atual sem consultar', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { ticketsClaimUntil: new Date(Date.now() + MINUTE) }, // a reserva usa a hora do banco
      });
      const res = await refresh(teams.a.admin);
      expect(res.status).toBe(200);
      expect(ticketReadingSchema.parse(res.body).status).toBe('pending');
      expect(fakeTickets.reads).toHaveLength(0);
    });

    it('membro não pode (403), e projeto de outra equipe não existe (404)', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      expect((await refresh(teams.a.member)).status).toBe(403);
      const other = await refresh(teams.b.admin, slug());
      expect(other.status).toBe(404);
      expect(apiErrorSchema.parse(other.body).code).toBe('NOT_FOUND');
      expect(fakeTickets.reads).toHaveLength(0);
    });

    it('projeto arquivado não é lido (404)', async () => {
      await connectTracker(send, teams.a.admin, slug());
      await environment('atlas', 'TAREFA-1');
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { archivedAt: START },
      });
      expect((await refresh(teams.a.admin)).status).toBe(404);
      expect(fakeTickets.reads).toHaveLength(0);
    });
  });
});
