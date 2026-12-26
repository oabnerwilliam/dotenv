// Consulta periódica dos tickets ligados ao gerenciador: título e status acompanham a plataforma.
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK, type Clock } from '../src/common/clock';
import { ENV, type Env } from '../src/config/env';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { DeployReaderService } from '../src/deploy-reader/deploy-reader.service';
import { EnvironmentsService } from '../src/environments/environments.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TicketSyncService } from '../src/tickets/ticket-sync.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import {
  fakeDeployments,
  fakeProviders,
  fakeStatuses,
  fakeTicket,
  fakeTickets,
} from './support/fake-providers';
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
    fakeStatuses.reset();
    fakeDeployments.byRepository = {};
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
  const project = () => prisma.project.findUniqueOrThrow({ where: { id: teams.a.project.id } });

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

  // A plataforma de tarefas só responde quando o teste mandar.
  function holdPlatform() {
    let answer!: () => void;
    const gate = new Promise<void>((resolve) => (answer = resolve));
    fakeTickets.duringRead = () => gate;
    return answer;
  }

  // A busca imediata dos deploys corre em segundo plano: devolve como esperar a que foi disparada.
  function watchBackground() {
    const spy = jest.spyOn(sync, 'readFilled');
    return async () => {
      expect(spy).toHaveBeenCalled();
      await Promise.all(spy.mock.results.map((result) => result.value as Promise<void>));
    };
  }
  afterEach(() => jest.restoreAllMocks());

  // Um ambiente vazio, um serviço e o aviso do pipeline de uma branch com ticket.
  async function pipeline() {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    // Em uso: o ambiente livre não recebe ticket pela branch (história 26).
    const env = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'atlas',
        slug: 'atlas',
        type: 'internal',
        usage: 'in_use',
      },
    });
    await prisma.service.create({
      data: { projectId: teams.a.project.id, name: 'api', baseBranch: 'main', order: 0 },
    });
    const generated = await send(
      teams.a.admin,
      'post',
      `/projects/${teams.a.project.slug}/pipeline-notice/token`,
      { replace: true },
    );
    expect(generated.status).toBe(200);
    const notify = (extra: object = {}) =>
      request(app.getHttpServer())
        .post('/ingest/deploys')
        .set('Authorization', `Bearer ${generated.body.token as string}`)
        .send({
          environment: 'atlas',
          service: 'api',
          branch: 'feat/TAREFA-1-relatorio',
          ...extra,
        });
    return { env, notify };
  }

  const read = { ticketTitle: 'Corrigir o relatório', ticketStatus: 'Em teste' };
  const onlyKey = {
    ticketKey: 'TAREFA-1',
    ticketTitle: null,
    ticketStatus: null,
    ticketOrigin: 'tracker',
  };

  // História 19 e chore 08: o deploy preenche a chave, e o título e o status são buscados na hora.
  it('ticket de um aviso: responde sem esperar a plataforma, e o título chega sem o agendador', async () => {
    const { env, notify } = await pipeline();
    // A rodada anterior acabou de passar: sem o deploy, o projeto só voltaria daqui a 5 minutos.
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { ticketsTriedAt: START },
    });
    const finished = watchBackground();
    const answer = holdPlatform();

    expect((await notify()).status).toBe(202);
    expect(await reload(env.id)).toMatchObject(onlyKey);

    answer();
    await finished();
    expect(await reload(env.id)).toMatchObject({ ...read, ticketOrigin: 'tracker' });
    // A rodada seguinte ainda lê o projeto inteiro.
    expect((await project()).ticketsTriedAt).toBeNull();
  });

  it('plataforma de tarefas fora do ar não impede o aviso, e o agendador tenta depois', async () => {
    const { env, notify } = await pipeline();
    const finished = watchBackground();
    fakeTickets.down = true;

    expect((await notify()).status).toBe(202);
    await finished();
    expect(await reload(env.id)).toMatchObject(onlyKey);

    fakeTickets.down = false;
    expect(await sync.readDue()).toBe(1);
    expect(await reload(env.id)).toMatchObject(read);
  });

  // Chore 07: o redeploy da mesma branch só muda a data; o ticket apagado à mão volta mesmo assim.
  it('redeploy idêntico com o ticket apagado à mão: o ticket volta e é buscado de novo', async () => {
    const { env, notify } = await pipeline();
    const finished = watchBackground();
    const at = (deployedAt: string) => ({ commit: 'abc1234', deployedAt });
    expect((await notify(at('2026-12-06T11:00:00Z'))).status).toBe(202);
    await finished();
    expect(await reload(env.id)).toMatchObject({ ticketKey: 'TAREFA-1', ...read });

    // A pessoa apaga o ticket, mantém as branches e o deploy da mesma branch e commit se repete.
    await prisma.environment.update({
      where: { id: env.id },
      data: { ticketKey: null, ticketTitle: null, ticketStatus: null },
    });
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { ticketsTriedAt: START },
    });
    expect((await notify(at('2026-12-06T12:00:00Z'))).status).toBe(202);
    await finished();

    expect(await reload(env.id)).toMatchObject({ ticketKey: 'TAREFA-1', ...read });
    expect((await project()).ticketsTriedAt).toBeNull();
  });

  it('ticket da leitura do código também é buscado sem o agendador', async () => {
    const tracker = await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const code = await send(teams.a.admin, 'post', '/connections', {
      kind: 'code',
      provider: 'falsa_codigo',
      name: 'Código da equipe',
      baseUrl: null,
      token: 'valido',
    });
    expect(code.status).toBe(201);
    const chosen = await send(
      teams.a.admin,
      'put',
      `/projects/${teams.a.project.slug}/connections`,
      { codeConnectionId: code.body.id as string, trackerConnectionId: tracker },
    );
    expect(chosen.status).toBe(200);
    // Em uso: o ambiente livre não recebe ticket pela branch (história 26).
    const env = await prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name: 'atlas',
        slug: 'atlas',
        type: 'internal',
        usage: 'in_use',
      },
    });
    await prisma.service.create({
      data: {
        projectId: teams.a.project.id,
        name: 'api',
        repositoryExternalId: 'acme/atlas-server',
        baseBranch: 'main',
        order: 0,
      },
    });
    fakeDeployments.byRepository['acme/atlas-server'] = [
      {
        externalId: '1',
        environment: 'atlas',
        branch: 'feat/TAREFA-1-relatorio',
        commit: 'a'.repeat(40),
        deployedAt: '2026-12-09T11:30:00.000Z',
      },
    ];
    const finished = watchBackground();

    expect(await app.get(DeployReaderService).readDue()).toBe(1);
    await finished();

    expect(await reload(env.id)).toMatchObject({ ticketKey: 'TAREFA-1', ...read });
  });

  // Chore 08: o "Usar" espera um pouco pelo título e pelo status do ticket que ele preenche.
  describe('"Usar" um ambiente sem ticket', () => {
    let environments: EnvironmentsService;
    let env: { id: string; version: number };

    beforeEach(async () => {
      environments = app.get(EnvironmentsService);
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      env = await prisma.environment.create({
        data: {
          projectId: teams.a.project.id,
          name: 'atlas',
          slug: 'atlas',
          type: 'internal',
          devName: 'Ana',
        },
      });
      const service = await prisma.service.create({
        data: { projectId: teams.a.project.id, name: 'api', baseBranch: 'main', order: 0 },
      });
      await prisma.environmentService.create({
        data: {
          environmentId: env.id,
          serviceId: service.id,
          branch: 'feat/TAREFA-1-relatorio',
        },
      });
    });
    afterEach(() => {
      environments.useWaitMs = 3_000;
    });

    const use = () =>
      send(teams.a.member, 'post', `/projects/${teams.a.project.slug}/environments/atlas/use`, {
        expectedReservationId: null,
        version: env.version,
      });

    it('responde já com o título e o status', async () => {
      const res = await use();

      expect(res.status).toBe(200);
      expect(res.body.ticket).toMatchObject({
        key: 'TAREFA-1',
        title: 'Corrigir o relatório',
        status: 'Em teste',
      });
      // A versão devolvida é a gravada: a próxima ação da pessoa não cai em conflito.
      expect(res.body.version).toBe((await reload(env.id)).version);
    });

    it('plataforma lenta: responde só com a chave, e o título é gravado depois', async () => {
      environments.useWaitMs = 200;
      const finished = watchBackground();
      const answer = holdPlatform();

      const res = await use();

      expect(res.status).toBe(200);
      expect(res.body.ticket).toMatchObject({ key: 'TAREFA-1', title: null, status: null });
      answer();
      await finished();
      expect(await reload(env.id)).toMatchObject(read);
    });

    it('plataforma fora do ar não impede o "Usar"', async () => {
      fakeTickets.down = true;

      const res = await use();

      expect(res.status).toBe(200);
      expect(res.body.ticket).toMatchObject({ key: 'TAREFA-1', title: null });
      expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ...onlyKey });
    });

    it('ambiente arquivado enquanto a busca corre: o "Usar" feito ainda responde', async () => {
      fakeTickets.duringRead = async () => {
        await prisma.environment.update({ where: { id: env.id }, data: { archivedAt: START } });
      };

      const res = await use();

      expect(res.status).toBe(200);
      expect(res.body.ticket).toMatchObject({ key: 'TAREFA-1' });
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

  // Chore 09: a consulta que já andava não tinha a chave que entrou no meio; ao terminar, ela não
  // pode apagar o pedido de nova leitura.
  it('ticket que entra durante a consulta é lido na rodada seguinte', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-1');
    const late = await environment('vega', null);
    fakeTickets.byKey['TAREFA-2'] = fakeTicket('TAREFA-2', 'Exportar a planilha');
    // O que um deploy faz: grava a chave e pede a leitura do projeto.
    fakeTickets.duringRead = async () => {
      fakeTickets.duringRead = null;
      await prisma.environment.update({
        where: { id: late.id },
        data: { ticketKey: 'TAREFA-2', ticketTitle: null, ticketStatus: null },
      });
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: { ticketsTriedAt: null },
      });
    };

    expect(await sync.readDue()).toBe(1);
    expect(await project()).toMatchObject({ ticketsTriedAt: null, ticketsClaimUntil: null });

    expect(await sync.readDue()).toBe(1);
    expect(await reload(late.id)).toMatchObject({
      ticketTitle: 'Exportar a planilha',
      ticketStatus: 'Em teste',
    });
    expect(await project()).toMatchObject({ ticketsTriedAt: START });
  });

  // Só chave que não estava na consulta conta como "entrou no meio": uma recusada estava, e pedir
  // nova leitura por ela consultaria a plataforma em laço.
  it('chave que a plataforma não acha não pede nova leitura', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    await environment('atlas', 'TAREFA-9');

    expect(await sync.readDue()).toBe(1);

    expect(await project()).toMatchObject({ ticketsTriedAt: START });
    expect(await sync.readDue()).toBe(0);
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

  // As duas equipes com a mesma chave de ticket e conexões válidas: cada ambiente precisa receber
  // a resposta da conexão da própria equipe. Com a conexão da Vega inválida (o teste acima), uma
  // resposta da Acme que chegasse à Vega só pareceria "não lida".
  it('mesma chave de ticket nas duas equipes: cada ambiente recebe a resposta da própria conexão', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug, 'valido-acme');
    await connectTracker(send, teams.b.admin, teams.b.project.slug, 'valido-vega');
    const acme = await environment('atlas', 'TAREFA-1');
    const vega = await environment('atlas', 'TAREFA-1', 'tracker', teams.b.project.id);
    fakeTickets.byToken = {
      'valido-acme': { 'TAREFA-1': fakeTicket('TAREFA-1', 'Título da Acme', 'Em teste') },
      'valido-vega': { 'TAREFA-1': fakeTicket('TAREFA-1', 'Título da Vega', 'Pronto') },
    };

    expect(await sync.readDue()).toBe(2);

    expect(await reload(acme.id)).toMatchObject({
      ticketTitle: 'Título da Acme',
      ticketStatus: 'Em teste',
    });
    expect(await reload(vega.id)).toMatchObject({
      ticketTitle: 'Título da Vega',
      ticketStatus: 'Pronto',
    });
    // Cada ambiente ganhou o próprio evento, e nenhum ficou na equipe errada.
    const events = await edited();
    expect(events.map((event) => event.environmentId).sort()).toEqual([acme.id, vega.id].sort());
  });

  // O banco aceita ligar ao projeto a conexão de tarefas de outra equipe (a chave estrangeira só
  // olha o id): a defesa é abrir a conexão com a equipe do projeto.
  it('conexão de tarefas de outra equipe ligada ao projeto por engano: a plataforma nem é chamada', async () => {
    const theirs = await connectTracker(send, teams.b.admin, teams.b.project.slug, 'valido-vega');
    await prisma.project.update({
      where: { id: teams.a.project.id },
      data: { trackerConnectionId: theirs },
    });
    const env = await environment('atlas', 'TAREFA-1');
    fakeTickets.byToken = {
      'valido-vega': { 'TAREFA-1': fakeTicket('TAREFA-1', 'Título da Vega') },
    };

    await sync.readDue();

    expect(fakeTickets.reads).toEqual([]);
    expect((await reload(env.id)).ticketTitle).toBe('Título antigo');
    expect(await edited()).toHaveLength(0);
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

  // História 26: o responsável continua sendo lido, mas o Dev não muda sozinho.
  describe('com "Dev acompanha o responsável" desligado', () => {
    const assign = (assignee: string | null) => {
      fakeTickets.byKey = {
        'TAREFA-1': { ...fakeTicket('TAREFA-1', 'Corrigir o relatório'), assignee },
      };
    };
    const turnOff = (projectId = teams.a.project.id) =>
      prisma.project.update({ where: { id: projectId }, data: { autoFollowAssignee: false } });
    const devChanges = async () =>
      (await edited()).filter((event) => JSON.stringify(event.data).includes('"dev"'));

    it('Dev vazio continua vazio; título e status seguem atualizados', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      await turnOff();
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({
        ticketTitle: 'Corrigir o relatório',
        ticketStatus: 'Em teste',
        devName: null,
        devOrigin: 'manual',
        devDetected: 'Alex Souza',
      });
      expect(await devChanges()).toHaveLength(0);
    });

    it('Dev que vinha do ticket fica com o nome, vira manual e o "Restaurar" o atualiza', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');
      await sync.readDue();
      await turnOff();

      advance(6 * MINUTE);
      assign('Bia Lima');
      await sync.readDue();

      const drifted = await reload(env.id);
      expect(drifted).toMatchObject({
        devName: 'Alex Souza',
        devOrigin: 'manual',
        devDetected: 'Bia Lima',
      });
      // Só o primeiro preenchimento, de antes de desligar, virou evento.
      expect(await devChanges()).toHaveLength(1);

      const restored = await send(
        teams.a.member,
        'post',
        `/projects/${teams.a.project.slug}/environments/atlas/dev/restore`,
        { version: drifted.version },
      );
      expect(restored.status).toBe(200);
      expect(await reload(env.id)).toMatchObject({ devName: 'Bia Lima', devOrigin: 'tracker' });
      expect(await devChanges()).toHaveLength(2);
    });

    it('a opção de outra equipe não vale aqui', async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      await turnOff(teams.b.project.id);
      const env = await environment('atlas', 'TAREFA-1');
      assign('Alex Souza');

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ devName: 'Alex Souza', devOrigin: 'tracker' });
    });
  });
  // Chore 08: quem acabou de gravar a chave pede a leitura só daqueles ambientes, sem esperar o
  // agendador.
  describe('busca imediata do ticket recém-preenchido', () => {
    const readFilled = (ids: string[], teamId = teams.a.team.id) =>
      sync.readFilled(teamId, teams.a.project.id, ids);
    const filled = async (slug: string, ticketKey: string) => {
      const created = await environment(slug, ticketKey);
      return prisma.environment.update({
        where: { id: created.id },
        data: { ticketTitle: null, ticketStatus: null },
      });
    };

    beforeEach(async () => {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      fakeTickets.byKey['TAREFA-1'] = {
        ...fakeTicket('TAREFA-1', 'Corrigir o relatório'),
        assignee: 'Alex Souza',
      };
    });

    // O outro tem a mesma chave: gravá-lo aqui, sem a regra de liberação, faria a consulta
    // periódica não ver a mudança de status dele, e ele nunca seria liberado.
    it('grava título, status e Dev só dos ambientes pedidos', async () => {
      const asked = await filled('atlas', 'TAREFA-1');
      const other = await filled('vega', 'TAREFA-1');

      await readFilled([asked.id]);

      expect(fakeTickets.reads).toEqual(['TAREFA-1']);
      expect(await reload(asked.id)).toMatchObject({
        ticketTitle: 'Corrigir o relatório',
        ticketStatus: 'Em teste',
        devName: 'Alex Souza',
        devOrigin: 'tracker',
        version: asked.version + 1,
      });
      expect(await reload(other.id)).toMatchObject({ ticketTitle: null, version: other.version });
      const events = await edited();
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ environmentId: asked.id, origin: 'tracker' });
    });

    // A rede de segurança: o pedido de leitura do projeto continua para o agendador.
    it('não registra a tentativa nem usa a reserva do projeto', async () => {
      const env = await filled('atlas', 'TAREFA-1');

      await readFilled([env.id]);

      expect(await project()).toMatchObject({ ticketsTriedAt: null, ticketsClaimUntil: null });
      expect(await sync.readDue()).toBe(1);
    });

    it('plataforma com erro não lança e deixa a chave', async () => {
      const env = await filled('atlas', 'TAREFA-1');
      fakeTickets.down = true;

      await expect(readFilled([env.id])).resolves.toBeUndefined();

      expect(await reload(env.id)).toMatchObject({
        ticketKey: 'TAREFA-1',
        ticketTitle: null,
        version: env.version,
      });
      expect(await project()).toMatchObject({ ticketsError: null });
    });

    it('plataforma presa desiste no prazo, sem lançar', async () => {
      const env = await filled('atlas', 'TAREFA-1');
      fakeTickets.duringRead = () => new Promise<void>(() => {});
      sync.readTimeoutMs = 200;
      try {
        await expect(readFilled([env.id])).resolves.toBeUndefined();
      } finally {
        sync.readTimeoutMs = 90_000;
      }
      expect((await reload(env.id)).ticketTitle).toBeNull();
    });

    it('não consulta com a equipe errada', async () => {
      const env = await filled('atlas', 'TAREFA-1');

      await readFilled([env.id], teams.b.team.id);

      expect(fakeTickets.reads).toEqual([]);
      expect((await reload(env.id)).ticketTitle).toBeNull();
    });

    it('com a consulta automática desligada, não consulta', async () => {
      const env = await filled('atlas', 'TAREFA-1');
      const config = app.get<Env>(ENV);
      config.TRACKER_SYNC_INTERVAL_SECONDS = 0;
      try {
        await readFilled([env.id]);
      } finally {
        config.TRACKER_SYNC_INTERVAL_SECONDS = 300;
      }
      expect(fakeTickets.reads).toEqual([]);
    });
  });

  describe('liberação pelo status do ticket (história 12)', () => {
    const DONE = 'Concluído';

    // O projeto com a regra ligada, o gerenciador com `Concluído` e um ambiente em uso cujo ticket
    // estava em outro status e passa a `Concluído` na plataforma.
    async function setup(rules: object = {}, env: object = {}) {
      await connectTracker(send, teams.a.admin, teams.a.project.slug);
      await prisma.project.update({
        where: { id: teams.a.project.id },
        data: {
          releaseOnStatus: true,
          releaseStatuses: [DONE, 'Closed'],
          trackerProjectKey: 'TAREFA',
          ...rules,
        },
      });
      fakeStatuses.byProject.TAREFA = ['A fazer', 'Em teste', DONE, 'Closed'];
      fakeTickets.byKey = { 'TAREFA-1': fakeTicket('TAREFA-1', 'Corrigir o relatório', DONE) };
      const created = await environment('atlas', 'TAREFA-1');
      return prisma.environment.update({
        where: { id: created.id },
        data: {
          usage: 'in_use',
          usageOrigin: 'manual',
          devName: 'Alex Souza',
          qaName: 'Bia Lima',
          ...env,
        },
      });
    }
    const released = () => prisma.event.findMany({ where: { type: 'released' } });

    it('libera o ambiente em uso, limpa ticket, Dev e QA e grava o evento com origem Tarefas', async () => {
      const env = await setup();

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({
        usage: 'free',
        usageSince: START,
        ticketKey: null,
        ticketTitle: null,
        ticketStatus: null,
        devName: null,
        qaName: null,
      });
      const events = await released();
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        environmentId: env.id,
        actorId: null,
        origin: 'tracker',
        data: { kind: 'usage', note: expect.stringContaining(DONE) },
      });
      // A mudança de status que levou à liberação também fica no Histórico, antes dela.
      expect(await edited()).toHaveLength(1);
    });

    it('vem desligada: com a regra desligada, nada é liberado', async () => {
      const env = await setup({ releaseOnStatus: false });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketStatus: DONE });
      expect(await released()).toHaveLength(0);
    });

    it('status que não foi escolhido não libera', async () => {
      const env = await setup({ releaseStatuses: ['Closed'] });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
      expect(await released()).toHaveLength(0);
    });

    it('o nome é exato: "concluído" não é "Concluído"', async () => {
      const env = await setup({ releaseStatuses: ['concluído'] });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
    });

    it('só libera ambiente em uso: livre fica livre', async () => {
      const env = await setup({}, { usage: 'free' });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'free', ticketStatus: DONE });
      expect(await released()).toHaveLength(0);
    });

    it('reservado e bloqueado não são liberados', async () => {
      const reserved = await setup();
      await prisma.reservation.create({
        data: { environmentId: reserved.id, userId: teams.a.member.id, expiresAt: null },
      });
      await sync.readDue();
      expect(await reload(reserved.id)).toMatchObject({ usage: 'in_use', ticketKey: 'TAREFA-1' });

      await prisma.reservation.deleteMany();
      await prisma.block.create({
        data: {
          environmentId: reserved.id,
          userId: teams.a.member.id,
          reason: 'infra',
          description: 'Troca do banco.',
        },
      });
      await prisma.environment.update({
        where: { id: reserved.id },
        data: { ticketStatus: 'A fazer' },
      });
      advance(6 * MINUTE);
      await sync.readDue();
      expect(await reload(reserved.id)).toMatchObject({ usage: 'in_use', ticketKey: 'TAREFA-1' });
      expect(await released()).toHaveLength(0);
    });

    it('lista de status indisponível ou sem o status escolhido: dúvida, não libera', async () => {
      const env = await setup();
      fakeStatuses.down = true;
      await sync.readDue();
      expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketStatus: DONE });

      // Renomeado na plataforma: o escolhido some da lista e não dispara.
      fakeStatuses.down = false;
      fakeStatuses.byProject.TAREFA = ['A fazer', 'Em teste', 'Finalizado'];
      await prisma.environment.update({
        where: { id: env.id },
        data: { ticketStatus: 'A fazer' },
      });
      advance(6 * MINUTE);
      await sync.readDue();
      expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketStatus: DONE });
      expect(await released()).toHaveLength(0);
    });

    it('ticket recém-ligado, sem status anterior, não libera na primeira leitura', async () => {
      const env = await setup({}, { ticketStatus: null });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use', ticketStatus: DONE });
      expect(await released()).toHaveLength(0);
    });

    it('ticket manual nunca é lido, então nunca libera', async () => {
      const env = await setup({}, { ticketOrigin: 'manual' });

      await sync.readDue();

      expect(await reload(env.id)).toMatchObject({ usage: 'in_use' });
      expect(fakeStatuses.calls).toEqual([]);
    });
  });
});
