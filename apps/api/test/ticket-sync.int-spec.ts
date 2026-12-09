// Consulta periódica dos tickets ligados ao gerenciador: título e status acompanham a plataforma.
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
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
import { fakeProviders, fakeTicket, fakeTickets } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

const START = new Date('2026-12-09T12:00:00.000Z');
const MINUTE = 60_000;

describe('consulta periódica dos tickets ligados', () => {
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
    // Cinco minutos: dá sentido a "ainda não é hora". O temporizador é desligado ao fechar a app.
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
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Corrigir o relatório') };
  });

  afterAll(async () => {
    process.env.TRACKER_SYNC_INTERVAL_SECONDS = '0';
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));

  // Um ambiente com ticket. `origin` diz se ele segue o gerenciador.
  async function environment(
    slug: string,
    ticketKey: string | null,
    origin: 'tracker' | 'manual' = 'tracker',
    projectId = teams.a.project.id,
  ) {
    return prisma.environment.create({
      data: {
        projectId,
        name: slug,
        slug,
        type: 'internal',
        ticketKey,
        ticketTitle: 'Título antigo',
        ticketStatus: 'A fazer',
        ticketOrigin: origin,
      },
    });
  }
  const reload = (id: string) => prisma.environment.findUniqueOrThrow({ where: { id } });
  const edited = () => prisma.event.findMany({ where: { type: 'edited' } });

  it('atualiza título e status, sobe a versão e grava "Editado" com origem Tarefas', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await environment('atlas', 'TAREFA-1');

    expect(await sync.readDue()).toBe(1);

    const after = await reload(env.id);
    expect(after).toMatchObject({
      ticketKey: 'TAREFA-1',
      ticketTitle: 'Corrigir o relatório',
      ticketStatus: 'Em teste',
      ticketOrigin: 'tracker',
      version: env.version + 1,
      usage: 'free',
    });
    const [event] = await edited();
    expect(event).toMatchObject({ origin: 'tracker', actorId: null, environmentId: env.id });
    expect(event?.data).toEqual({
      changes: [
        { field: 'ticketTitle', from: 'Título antigo', to: 'Corrigir o relatório' },
        { field: 'ticketStatus', from: 'A fazer', to: 'Em teste' },
      ],
    });
    const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(project).toMatchObject({
      ticketsTriedAt: START,
      ticketsError: null,
      ticketsClaimUntil: null,
    });
  });

  // História 19: o deploy numa branch com ticket preenche o ambiente vazio, e com a conexão de
  // tarefas o ticket segue o gerenciador; a consulta seguinte traz título e status.
  it('ticket vindo de um deploy segue o gerenciador e é lido na próxima rodada', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await prisma.environment.create({
      data: { projectId: teams.a.project.id, name: 'atlas', slug: 'atlas', type: 'internal' },
    });
    await prisma.service.create({
      data: { projectId: teams.a.project.id, name: 'api', baseBranch: 'main', order: 0 },
    });
    // A rodada anterior acabou de passar: sem o deploy, o projeto só voltaria daqui a 5 minutos.
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { ticketsTriedAt: START },
    });
    const generated = await send(
      teams.a.admin,
      'post',
      `/projects/${teams.a.project.slug}/pipeline-notice/token`,
      { replace: true },
    );
    expect(generated.status).toBe(200);
    const notice = await request(app.getHttpServer())
      .post('/ingest/deploys')
      .set('Authorization', `Bearer ${generated.body.token as string}`)
      .send({ environment: 'atlas', service: 'api', branch: 'feat/TAREFA-1-relatorio' });
    expect(notice.status).toBe(202);

    expect(await reload(env.id)).toMatchObject({
      ticketKey: 'TAREFA-1',
      ticketTitle: null,
      ticketStatus: null,
      ticketOrigin: 'tracker',
    });
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } }))
        .ticketsTriedAt,
    ).toBeNull();

    expect(await sync.readDue()).toBe(1);
    expect(await reload(env.id)).toMatchObject({
      ticketTitle: 'Corrigir o relatório',
      ticketStatus: 'Em teste',
      ticketOrigin: 'tracker',
    });
  });

  it('sem mudança não grava nada nem sobe a versão', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await environment('atlas', 'TAREFA-1');
    await sync.readDue();
    advance(6 * MINUTE);
    await sync.readDue();
    expect((await reload(env.id)).version).toBe(env.version + 1);
    expect(await edited()).toHaveLength(1);
  });

  it('a mesma chave em dois ambientes é lida uma vez só', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-1');
    await environment('vega', 'TAREFA-1');
    await sync.readDue();
    expect(fakeTickets.reads).toEqual(['TAREFA-1']);
    expect(await edited()).toHaveLength(2);
  });

  it('nunca mexe em ticket manual, em ambiente arquivado nem em reserva', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const manual = await environment('atlas', 'TAREFA-1', 'manual');
    const archived = await environment('vega', 'TAREFA-1');
    await prisma.environment.update({ where: { id: archived.id }, data: { archivedAt: START } });

    expect(await sync.readDue()).toBe(0);
    expect((await reload(manual.id)).ticketTitle).toBe('Título antigo');
    expect((await reload(archived.id)).ticketTitle).toBe('Título antigo');
    expect(fakeTickets.reads).toEqual([]);
  });

  it('ticket que sumiu da plataforma fica como está', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await environment('atlas', 'TAREFA-9');
    await sync.readDue();
    expect(await reload(env.id)).toMatchObject({
      ticketTitle: 'Título antigo',
      version: env.version,
    });
  });

  it('só relê depois do intervalo', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-1');
    await sync.readDue();
    advance(4 * MINUTE);
    expect(await sync.readDue()).toBe(0);
    advance(2 * MINUTE);
    expect(await sync.readDue()).toBe(1);
  });

  it('ticket trocado à mão durante a consulta não é sobrescrito', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await environment('atlas', 'TAREFA-1');
    fakeTickets.duringRead = async () => {
      await prisma.environment.update({
        where: { id: env.id },
        data: { ticketKey: 'AC-7', ticketTitle: 'Outro', ticketOrigin: 'manual' },
      });
    };
    await sync.readDue();
    expect(await reload(env.id)).toMatchObject({ ticketKey: 'AC-7', ticketTitle: 'Outro' });
    expect(await edited()).toHaveLength(0);
  });

  it('plataforma fora do ar grava o motivo e não muda nada', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const env = await environment('atlas', 'TAREFA-1');
    fakeTickets.down = true;
    expect(await sync.readDue()).toBe(1);
    expect((await reload(env.id)).ticketTitle).toBe('Título antigo');
    const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(project).toMatchObject({ ticketsTriedAt: START, ticketsError: 'unavailable' });
  });

  it('prazo estourado grava o que já chegou e deixa o resto para a próxima rodada', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const keys = ['TAREFA-1', 'TAREFA-2', 'TAREFA-3', 'TAREFA-4'];
    const envs = await Promise.all(keys.map((key, index) => environment(`amb-${index + 1}`, key)));
    fakeTickets.byKey = Object.fromEntries(
      keys.map((key) => [key, fakeTicket(key, `Novo ${key}`)]),
    );
    // Os três primeiros chegam juntos (um lote); o quarto não responde nunca.
    fakeTickets.duringRead = () =>
      fakeTickets.reads.length === 4 ? new Promise<void>(() => {}) : Promise.resolve();
    sync.readTimeoutMs = 200;
    try {
      expect(await sync.readDue()).toBe(1);
    } finally {
      sync.readTimeoutMs = 90_000;
    }

    const stuck = fakeTickets.reads[3];
    for (const env of envs) {
      const saved = await reload(env.id);
      expect(saved.ticketTitle).toBe(
        env.ticketKey === stuck ? 'Título antigo' : `Novo ${env.ticketKey}`,
      );
    }
    const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(project.ticketsError).toBe('unavailable');
  });

  it('token recusado grava o motivo da plataforma', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug, 'invalido');
    await environment('atlas', 'TAREFA-1');
    await sync.readDue();
    const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
    expect(project.ticketsError).toBe('invalid_credential');
  });

  it('projeto reservado por outra instância não é lido', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-1');
    await prisma.$executeRaw`UPDATE projects SET tickets_claim_until = now() + interval '5 minutes'`;
    expect(await sync.readDue()).toBe(0);
    expect(fakeTickets.reads).toEqual([]);
  });

  it('duas rodadas ao mesmo tempo leem o projeto uma vez só', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-1');
    const [first, second] = await Promise.all([sync.readDue(), sync.readDue()]);
    expect(first + second).toBe(1);
    expect(fakeTickets.reads).toEqual(['TAREFA-1']);
  });

  it('cada equipe só lê com a própria conexão', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await connectTracker(send, teams.b.admin, teams.b.project.slug, 'invalido');
    const own = await environment('atlas', 'TAREFA-1');
    const other = await environment('vega', 'TAREFA-1', 'tracker', teams.b.project.id);
    await sync.readDue();
    expect((await reload(own.id)).ticketTitle).toBe('Corrigir o relatório');
    expect((await reload(other.id)).ticketTitle).toBe('Título antigo');
  });

  // História 20: o responsável do ticket vira o Dev.
  describe('Dev pelo responsável do ticket', () => {
    const assign = (assignee: string | null) => {
      fakeTickets.byKey = {
        'TAREFA-1': { ...fakeTicket('TAREFA-1', 'Corrigir o relatório'), assignee },
      };
    };

    it('preenche o Dev vazio, grava o detectado e registra o evento com origem Tarefas', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({
        devName: 'Alex Souza',
        devOrigin: 'tracker',
        devDetected: 'Alex Souza',
      });
      const [event] = await edited();
      expect(event?.data).toEqual({
        changes: [
          { field: 'ticketTitle', from: 'Título antigo', to: 'Corrigir o relatório' },
          { field: 'ticketStatus', from: 'A fazer', to: 'Em teste' },
          { field: 'dev', from: null, to: 'Alex Souza' },
        ],
      });
    });

    it('nunca sobrescreve o Dev manual: só guarda o detectado, sem evento', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1');
      await prisma.environment.update({
        where: { id: env.id },
        data: {
          devName: 'Bia Lima',
          ticketTitle: 'Corrigir o relatório',
          ticketStatus: 'Em teste',
        },
      });
      assign('Alex Souza');

      await sync.readDue();

      const after = await reload(env.id);
      expect(after).toMatchObject({
        devName: 'Bia Lima',
        devOrigin: 'manual',
        devDetected: 'Alex Souza',
        version: env.version + 1,
      });
      expect(await edited()).toHaveLength(0);
    });

    it('acompanha a troca do responsável e a falta dele', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');
      await sync.readDue();

      advance(6 * MINUTE);
      assign('Bia Lima');
      await sync.readDue();
      expect(await reload(env.id)).toMatchObject({ devName: 'Bia Lima', devDetected: 'Bia Lima' });

      advance(6 * MINUTE);
      assign(null);
      await sync.readDue();
      expect(await reload(env.id)).toMatchObject({
        devName: null,
        devOrigin: 'manual',
        devDetected: null,
      });
    });

    it('não devolve o Dev que a pessoa apagou enquanto o responsável é o mesmo', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');
      await sync.readDue();
      await prisma.environment.update({
        where: { id: env.id },
        data: { devName: null, devOrigin: 'manual' },
      });

      advance(6 * MINUTE);
      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ devName: null, devDetected: 'Alex Souza' });
    });

    it('ticket que não segue o gerenciador não mexe no Dev', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1', 'manual');
      assign('Alex Souza');

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ devName: null, devDetected: null });
    });
  });
});
