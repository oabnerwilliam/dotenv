// Ticket escolhido na busca (ligado ao gerenciador) ao reservar e ao editar: a API lê o ticket
// na plataforma e não confia no título e no status que a tela mandou.
import { apiErrorSchema, environmentViewSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeProviders, fakeTicket, fakeTickets } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('ticket ligado ao gerenciador', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let environment: { id: string; slug: string };

  beforeAll(async () => {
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
        .useValue(async () => ['203.0.113.10']),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    environment = await prisma.environment.create({
      data: { projectId: teams.a.project.id, name: 'Atlas', slug: 'atlas', type: 'internal' },
    });
    fakeTickets.reset();
    fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Corrigir o relatório') };
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const path = (action: string) =>
    `/projects/${teams.a.project.slug}/environments/${environment.slug}/${action}`;
  const reserve = (body: object) =>
    send(teams.a.member, 'post', path('reservation'), {
      duration: 'H4',
      ticketKey: null,
      ticketTitle: null,
      note: null,
      ...body,
    });
  const edit = async (ticket: object) => {
    const { version } = await row();
    return send(teams.a.member, 'patch', path('details'), {
      version,
      usage: 'in_use',
      ticket: { key: null, title: null, status: null, ...ticket },
      // Livre para em uso exige Dev (história 21); estes testes são sobre o ticket.
      devName: 'Dev Acme',
      qaName: null,
      services: [],
    });
  };
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });
  const ticketOf = async () => {
    const { ticketKey, ticketTitle, ticketStatus, ticketOrigin } = await row();
    return { ticketKey, ticketTitle, ticketStatus, ticketOrigin };
  };
  const connect = (token = 'valido') => connectTracker(send, teams.a.admin, teams.a.project.slug, token);

  describe('reservar', () => {
    it('grava o que a plataforma diz, não o que a tela mandou', async () => {
      await connect();
      const res = await reserve({ ticketKey: 'tarefa-1', ticketTitle: 'Forjado', ticketLinked: true });
      expect(res.status).toBe(201);
      expect(environmentViewSchema.parse(res.body).ticket).toEqual({
        key: 'TAREFA-1',
        title: 'Corrigir o relatório',
        status: 'Em teste',
        origin: 'tracker',
      });
      expect(fakeTickets.reads).toEqual(['tarefa-1']);
    });

    it('ticket que a plataforma não tem é recusado no campo, e nada é reservado', async () => {
      await connect();
      const res = await reserve({ ticketKey: 'TAREFA-9', ticketLinked: true });
      expect(res.status).toBe(400);
      expect(apiErrorSchema.parse(res.body).fields).toEqual({
        ticketKey: 'Este ticket não foi encontrado no gerenciador de tarefas.',
      });
      expect(await prisma.reservation.count()).toBe(0);
    });

    it('plataforma fora do ar não impede reservar: fica ligado com o que a tela mandou', async () => {
      await connect();
      fakeTickets.down = true;
      const res = await reserve({ ticketKey: 'TAREFA-1', ticketTitle: 'Da busca', ticketLinked: true });
      expect(res.status).toBe(201);
      expect(await ticketOf()).toEqual({
        ticketKey: 'TAREFA-1',
        ticketTitle: 'Da busca',
        ticketStatus: null,
        ticketOrigin: 'tracker',
      });
    });

    it('sem conexão de tarefas, o ticket ligado vira manual', async () => {
      const res = await reserve({ ticketKey: 'TAREFA-1', ticketTitle: 'Digitado', ticketLinked: true });
      expect(res.status).toBe(201);
      expect((await ticketOf()).ticketOrigin).toBe('manual');
      expect(fakeTickets.reads).toEqual([]);
    });

    it('o mesmo ticket já ligado não é reescrito nem consultado', async () => {
      await connect();
      await prisma.environment.update({
        where: { id: environment.id },
        data: {
          ticketKey: 'TAREFA-1',
          ticketTitle: 'Atualizado pela consulta',
          ticketStatus: 'Em teste',
          ticketOrigin: 'tracker',
        },
      });
      const res = await reserve({ ticketKey: 'TAREFA-1', ticketTitle: 'Velho', ticketLinked: true });
      expect(res.status).toBe(201);
      expect(fakeTickets.reads).toEqual([]);
      expect((await ticketOf()).ticketTitle).toBe('Atualizado pela consulta');
    });

    it('ticket digitado continua manual e não consulta a plataforma', async () => {
      await connect();
      const res = await reserve({ ticketKey: 'TAREFA-1', ticketTitle: 'Digitado' });
      expect(res.status).toBe(201);
      expect(await ticketOf()).toMatchObject({ ticketTitle: 'Digitado', ticketOrigin: 'manual' });
      expect(fakeTickets.reads).toEqual([]);
    });
  });

  describe('usar', () => {
    const use = async () => {
      const { version } = await row();
      return send(teams.a.member, 'post', path('use'), { expectedReservationId: null, version });
    };

    // Um ambiente livre com Dev e uma branch que aponta para um ticket.
    async function withBranch() {
      await prisma.environment.update({ where: { id: environment.id }, data: { devName: 'Ana' } });
      const service = await prisma.service.create({
        data: { projectId: teams.a.project.id, name: 'web', order: 0, baseBranch: 'main' },
      });
      await prisma.environmentService.create({
        data: { environmentId: environment.id, serviceId: service.id, branch: 'feat/TAREFA-1-x' },
      });
    }

    it('com o gerenciador ligado, o ticket das branches segue o gerenciador e a consulta é pedida já', async () => {
      await connect();
      await withBranch();
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { ticketsTriedAt: new Date('2026-12-22T11:00:00.000Z') },
      });
      fakeTickets.reads = [];

      const res = await use();

      expect(res.status).toBe(200);
      expect(await ticketOf()).toMatchObject({ ticketKey: 'TAREFA-1', ticketOrigin: 'tracker' });
      // Só a chave: com a consulta automática desligada (o padrão dos testes) não há busca na hora
      // (a busca ligada está em `ticket-sync.int-spec.ts`).
      expect(fakeTickets.reads).toEqual([]);
      const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
      expect(project.ticketsTriedAt).toBeNull();
    });

    it('sem gerenciador, o ticket das branches fica manual e a consulta não é mexida', async () => {
      await withBranch();
      const tried = new Date('2026-12-22T11:00:00.000Z');
      await prisma.project.update({ where: { id: teams.a.project.id }, data: { ticketsTriedAt: tried } });

      const res = await use();

      expect(res.status).toBe(200);
      expect(await ticketOf()).toMatchObject({ ticketKey: 'TAREFA-1', ticketOrigin: 'manual' });
      const project = await prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });
      expect(project.ticketsTriedAt).toEqual(tried);
    });
  });

  describe('editar', () => {
    it('ligar um ticket grava o da plataforma e registra a mudança', async () => {
      await connect();
      const res = await edit({ key: 'TAREFA-1', title: 'x', status: 'y', linked: true });
      expect(res.status).toBe(200);
      expect(await ticketOf()).toEqual({
        ticketKey: 'TAREFA-1',
        ticketTitle: 'Corrigir o relatório',
        ticketStatus: 'Em teste',
        ticketOrigin: 'tracker',
      });
      const [event] = await prisma.event.findMany({ where: { type: 'edited' } });
      expect(event?.data).toMatchObject({
        changes: expect.arrayContaining([
          { field: 'ticketTitle', from: null, to: 'Corrigir o relatório' },
        ]),
      });
    });

    it('o mesmo ticket ligado não consulta de novo e mantém título e status gravados', async () => {
      await connect();
      await edit({ key: 'TAREFA-1', linked: true });
      fakeTickets.reads = [];
      const res = await edit({ key: 'TAREFA-1', title: 'Forjado', status: 'Forjado', linked: true });
      expect(res.status).toBe(200);
      expect(fakeTickets.reads).toEqual([]);
      expect((await ticketOf()).ticketTitle).toBe('Corrigir o relatório');
    });

    it('"Digitar à mão" passa o mesmo ticket a manual, mesmo sem mudar o texto', async () => {
      await connect();
      await edit({ key: 'TAREFA-1', linked: true });
      const before = await row();
      const res = await edit({
        key: 'TAREFA-1',
        title: 'Corrigir o relatório',
        status: 'Em teste',
        linked: false,
      });
      expect(res.status).toBe(200);
      const after = await row();
      expect(after.ticketOrigin).toBe('manual');
      expect(after.version).toBe(before.version + 1);
    });

    it('plataforma fora do ar não impede editar: fica ligado com o que a tela mandou', async () => {
      await connect();
      fakeTickets.down = true;
      const res = await edit({ key: 'TAREFA-1', title: 'Da busca', status: 'Em teste', linked: true });
      expect(res.status).toBe(200);
      expect(await ticketOf()).toEqual({
        ticketKey: 'TAREFA-1',
        ticketTitle: 'Da busca',
        ticketStatus: 'Em teste',
        ticketOrigin: 'tracker',
      });
    });

    it('ticket que a plataforma não tem é recusado no campo', async () => {
      await connect();
      const res = await edit({ key: 'TAREFA-9', linked: true });
      expect(res.status).toBe(400);
      expect(apiErrorSchema.parse(res.body).fields).toEqual({
        'ticket.key': 'Este ticket não foi encontrado no gerenciador de tarefas.',
      });
    });

    it('conexão de outra equipe não é usada', async () => {
      const other = await connectTracker(send, teams.b.admin, teams.b.project.slug);
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { trackerConnectionId: other },
      });
      const res = await edit({ key: 'TAREFA-1', title: 'Digitado', linked: true });
      expect(res.status).toBe(200);
      expect(fakeTickets.reads).toEqual([]);
      expect((await ticketOf()).ticketOrigin).toBe('manual');
    });
  });
});
