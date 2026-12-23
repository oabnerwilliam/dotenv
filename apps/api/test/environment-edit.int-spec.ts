import {
  apiErrorSchema,
  boardSchema,
  type EnvironmentView,
  environmentViewSchema,
} from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { JWKS } from '../src/auth/token-verifier';
import { CLOCK } from '../src/common/clock';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const NOW = new Date('2026-12-01T10:00:00.000Z');
const SINCE = new Date('2026-11-27T09:30:00.000Z');
const DEPLOY = new Date('2026-11-28T08:00:00.000Z');
const NOT_FOUND = { code: 'NOT_FOUND', message: 'Ambiente não encontrado.' };
const CONFLICT = { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este ambiente.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
type Person = Teams['a']['member'];
type Service = { id: string; name: string };

describe('edição manual de ambiente', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;
  let clockNow = NOW;
  let web: Service;
  let api: Service;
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
    web = await addService('web', 0);
    api = await addService('api', 1);
    environment = await addEnvironment('Atlas', 'atlas');
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const detailsPath = (slug = environment.slug, project = teams.a.project.slug) =>
    `/projects/${project}/environments/${slug}/details`;
  const edit = (body: object, person: Person = teams.a.member, slug?: string, project?: string) =>
    send(person, 'patch', detailsPath(slug, project), body);

  function addService(name: string, order: number, projectId = teams.a.project.id) {
    return prisma.service.create({ data: { projectId, name, order, baseBranch: 'main' } });
  }

  function addEnvironment(
    name: string,
    slug: string,
    extra: Partial<Prisma.EnvironmentUncheckedCreateInput> = {},
  ) {
    return prisma.environment.create({
      data: {
        projectId: teams.a.project.id,
        name,
        slug,
        type: 'internal',
        usageSince: SINCE,
        ...extra,
      },
    });
  }

  // O corpo que não muda nada, com a version que o ambiente tem. `extra` sobrescreve.
  function body(extra: Record<string, unknown> = {}, services = [web, api]) {
    return {
      version: 0,
      usage: 'free',
      ticket: { key: null, title: null, status: null },
      devName: null,
      qaName: null,
      services: services.map((service) => ({
        serviceId: service.id,
        branch: null,
        deployedAt: null,
      })),
      ...extra,
    };
  }

  const withBranch = (
    service: Service,
    branch: string | null,
    deployedAt: string | null = null,
  ) => ({
    serviceId: service.id,
    branch,
    deployedAt,
  });

  /** 200 no contrato, sem campo a mais. */
  async function ok(response: Awaited<ReturnType<typeof edit>>): Promise<EnvironmentView> {
    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual(environmentViewSchema.parse(response.body));
    return environmentViewSchema.parse(response.body);
  }

  const events = () => prisma.event.findMany({ orderBy: { occurredAt: 'asc' } });
  const row = () => prisma.environment.findUniqueOrThrow({ where: { id: environment.id } });
  const serviceRows = () => prisma.environmentService.findMany();

  async function expectNothingWritten(version = 0) {
    await expect(row()).resolves.toMatchObject({ version, usage: 'free', ticketKey: null });
    await expect(events()).resolves.toEqual([]);
  }

  it('edita uso, ticket, Dev, QA e branches e devolve o ambiente completo', async () => {
    const response = await edit(
      body({
        usage: 'in_use',
        ticket: { key: 'ATL-12', title: 'Filtros', status: 'Em andamento' },
        devName: 'Dev Acme',
        qaName: 'QA Acme',
        services: [withBranch(web, 'feat/ATL-12-filtros'), withBranch(api, 'main')],
      }),
    );

    const view = await ok(response);

    expect(view).toMatchObject({
      id: environment.id,
      version: 1,
      status: 'uso',
      usage: 'in_use',
      ticket: { key: 'ATL-12', title: 'Filtros', status: 'Em andamento', origin: 'manual' },
      dev: { name: 'Dev Acme', origin: 'manual' },
      qa: { name: 'QA Acme', origin: 'manual' },
    });
    expect(view.services.map((service) => [service.name, service.branch, service.origin])).toEqual([
      ['web', 'feat/ATL-12-filtros', 'manual'],
      ['api', 'main', 'manual'],
    ]);
    await expect(row()).resolves.toMatchObject({
      version: 1,
      usageOrigin: 'manual',
      ticketOrigin: 'manual',
      devOrigin: 'manual',
      qaOrigin: 'manual',
    });
  });

  // História 19: o ticket que um deploy preencheu continua com a origem dele enquanto ninguém o
  // muda; mexer nele o passa a manual.
  it('editar sem mexer no ticket vindo de um deploy mantém a origem dele', async () => {
    await prisma.environment.update({
      where: { id: environment.id },
      data: { ticketKey: 'ATL-7', ticketOrigin: 'pipeline' },
    });
    const ticket = { key: 'ATL-7', title: null, status: null };

    const kept = await ok(await edit(body({ ticket, devName: 'Dev Acme' })));
    expect(kept.ticket).toEqual({ ...ticket, origin: 'pipeline' });
    await expect(row()).resolves.toMatchObject({ ticketOrigin: 'pipeline' });

    const changed = await ok(
      await edit(
        body({ version: 1, ticket: { ...ticket, title: 'Filtros' }, devName: 'Dev Acme' }),
      ),
    );
    expect(changed.ticket).toMatchObject({ key: 'ATL-7', title: 'Filtros', origin: 'manual' });
  });

  it('admin e membro podem editar', async () => {
    await ok(await edit(body({ devName: 'Dev Acme' }), teams.a.admin));
    await ok(await edit(body({ version: 1, qaName: 'QA Acme' }, [web, api]), teams.a.member));

    await expect(row()).resolves.toMatchObject({ version: 2 });
  });

  describe('em uso exige Dev', () => {
    it('livre para em uso sem Dev: 400 no devName e nada é gravado', async () => {
      const response = await edit(body({ usage: 'in_use' }));

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body).fields).toHaveProperty('devName');
      await expectNothingWritten();
    });

    it('livre para em uso com o Dev preenchido salva', async () => {
      const view = await ok(await edit(body({ usage: 'in_use', devName: 'Dev Acme' })));

      expect(view).toMatchObject({ status: 'uso', usage: 'in_use', dev: { name: 'Dev Acme' } });
    });

    it('já em uso sem Dev (marcado por um deploy): editar o QA salva', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { usage: 'in_use', usageOrigin: 'pipeline' },
      });

      const view = await ok(await edit(body({ usage: 'in_use', qaName: 'QA Acme' })));

      expect(view).toMatchObject({ usage: 'in_use', dev: null, qa: { name: 'QA Acme' } });
    });

    it('livre para livre sem Dev salva', async () => {
      await ok(await edit(body({ qaName: 'QA Acme' })));
    });
  });

  it('usoDesde só muda quando o uso muda', async () => {
    const ticketOnly = await ok(
      await edit(body({ ticket: { key: 'ATL-1', title: null, status: null } })),
    );

    expect(ticketOnly.statusSince).toBe(SINCE.toISOString());

    const changedUse = await ok(
      await edit(
        body({
          version: 1,
          usage: 'in_use',
          ticket: { key: 'ATL-1', title: null, status: null },
          devName: 'Dev Acme',
        }),
      ),
    );

    expect(changedUse.statusSince).toBe(NOW.toISOString());
  });

  it('branch trocada sem data assume agora', async () => {
    const view = await ok(
      await edit(body({ services: [withBranch(web, 'feat/x'), withBranch(api, null)] })),
    );

    expect(view.services[0]).toMatchObject({ branch: 'feat/x', deployedAt: NOW.toISOString() });
    expect(view.services[1]).toMatchObject({ branch: null, deployedAt: null });
  });

  it('branch trocada com data nova mantém a data', async () => {
    const view = await ok(
      await edit(
        body({
          services: [withBranch(web, 'feat/x', DEPLOY.toISOString()), withBranch(api, null)],
        }),
      ),
    );

    expect(view.services[0]).toMatchObject({ branch: 'feat/x', deployedAt: DEPLOY.toISOString() });
  });

  describe('com uma branch já registrada', () => {
    beforeEach(async () => {
      await prisma.environmentService.create({
        data: {
          environmentId: environment.id,
          serviceId: web.id,
          branch: 'feat/antiga',
          deployedAt: DEPLOY,
          branchOrigin: 'code',
        },
      });
    });

    it('branch trocada com a mesma data assume agora', async () => {
      const view = await ok(
        await edit(
          body({
            services: [withBranch(web, 'feat/nova', DEPLOY.toISOString()), withBranch(api, null)],
          }),
        ),
      );

      expect(view.services[0]).toMatchObject({
        branch: 'feat/nova',
        deployedAt: NOW.toISOString(),
        origin: 'manual',
      });
    });

    it('branch apagada zera a data', async () => {
      const view = await ok(
        await edit(
          body({ services: [withBranch(web, null, DEPLOY.toISOString()), withBranch(api, null)] }),
        ),
      );

      expect(view.services[0]).toMatchObject({ branch: null, deployedAt: null });
      // A linha continua, com os campos vazios.
      await expect(serviceRows()).resolves.toMatchObject([
        { serviceId: web.id, branch: null, deployedAt: null },
      ]);
    });

    it('só a data mudou', async () => {
      const nova = new Date('2026-11-30T15:00:00.000Z');

      const view = await ok(
        await edit(
          body({
            services: [withBranch(web, 'feat/antiga', nova.toISOString()), withBranch(api, null)],
          }),
        ),
      );

      expect(view.services[0]).toMatchObject({
        branch: 'feat/antiga',
        deployedAt: nova.toISOString(),
      });
      await expect(events()).resolves.toMatchObject([
        {
          data: {
            changes: [
              {
                field: 'deployedAt',
                service: 'web',
                from: DEPLOY.toISOString(),
                to: nova.toISOString(),
              },
            ],
          },
        },
      ]);
    });

    it('serviço que não mudou mantém a origem', async () => {
      await ok(
        await edit(
          body({
            devName: 'Dev Acme',
            services: [withBranch(web, 'feat/antiga', DEPLOY.toISOString()), withBranch(api, null)],
          }),
        ),
      );

      await expect(serviceRows()).resolves.toMatchObject([{ branchOrigin: 'code' }]);
    });
  });

  // História 20: o Dev que vem do responsável do ticket.
  describe('Dev pelo ticket', () => {
    const followed = {
      ticketKey: 'ACME-1',
      ticketTitle: 'Relatório',
      ticketStatus: 'Em teste',
      ticketOrigin: 'tracker' as const,
      devName: 'Alex Souza',
      devOrigin: 'tracker' as const,
      devDetected: 'Alex Souza',
    };
    const linkedTicket = { key: 'ACME-1', title: 'Relatório', status: 'Em teste', linked: true };
    const restoreDev = (version: number, person: Person = teams.a.member) =>
      send(
        person,
        'post',
        `/projects/${teams.a.project.slug}/environments/${environment.slug}/dev/restore`,
        { version },
      );

    beforeEach(async () => {
      await prisma.environment.update({ where: { id: environment.id }, data: followed });
    });

    it('a view traz o Dev, a origem e o detectado', async () => {
      const response = await edit(body({ ticket: linkedTicket, devName: 'Alex Souza' }));
      const view = await ok(response);
      expect(view.dev).toEqual({ name: 'Alex Souza', origin: 'tracker' });
      expect(view.devDetected).toBe('Alex Souza');
      expect(view.version).toBe(0);
    });

    it('trocar o Dev o passa para manual e guarda o detectado', async () => {
      const view = await ok(await edit(body({ ticket: linkedTicket, devName: 'Bia Lima' })));
      expect(view.dev).toEqual({ name: 'Bia Lima', origin: 'manual' });
      expect(view.devDetected).toBe('Alex Souza');
      expect(await row()).toMatchObject({ ticketOrigin: 'tracker' });
    });

    it('escolher o próprio responsável do ticket volta a seguir o ticket', async () => {
      await prisma.environment.update({
        where: { id: environment.id },
        data: { devName: 'Bia Lima', devOrigin: 'manual' },
      });
      const view = await ok(await edit(body({ ticket: linkedTicket, devName: 'Alex Souza' })));
      expect(view.dev).toEqual({ name: 'Alex Souza', origin: 'tracker' });
    });

    it('desligar o ticket do gerenciador mantém o Dev, mas ele deixa de seguir ninguém', async () => {
      const view = await ok(
        await edit(
          body({
            ticket: { key: 'ACME-1', title: 'Relatório', status: 'Em teste', linked: false },
            devName: 'Alex Souza',
          }),
        ),
      );
      expect(view.dev).toEqual({ name: 'Alex Souza', origin: 'manual' });
      expect(view.devDetected).toBeNull();
      expect(view.ticket?.origin).toBe('manual');
    });

    it('trocar para outro ticket do gerenciador esquece o responsável do anterior', async () => {
      const view = await ok(
        await edit(
          body({
            ticket: { key: 'ACME-1', title: 'Relatório', status: 'Em teste', linked: true },
            devName: 'Alex Souza',
          }),
        ),
      );
      expect(view.devDetected).toBe('Alex Souza');
      // Outro ticket, sem conexão para lê-lo: fica manual, e o Dev que o seguia é esvaziado.
      const swapped = await ok(
        await edit(
          body({
            version: view.version,
            ticket: { key: 'ACME-2', title: 'Outro', status: 'Em teste', linked: false },
            devName: 'Alex Souza',
          }),
        ),
      );
      expect(swapped.devDetected).toBeNull();
      expect(swapped.dev).toEqual({ name: 'Alex Souza', origin: 'manual' });
    });

    it('liberar o ambiente apaga o detectado', async () => {
      await prisma.environment.update({ where: { id: environment.id }, data: { usage: 'in_use' } });
      const res = await send(
        teams.a.member,
        'post',
        `/projects/${teams.a.project.slug}/environments/${environment.slug}/release`,
        { version: 0, expectedReservationId: null, note: null },
      );
      expect(res.status).toBe(200);
      expect(await row()).toMatchObject({ devName: null, devOrigin: 'manual', devDetected: null });
    });

    describe('Restaurar', () => {
      beforeEach(async () => {
        await prisma.environment.update({
          where: { id: environment.id },
          data: { devName: 'Bia Lima', devOrigin: 'manual' },
        });
      });

      it('volta ao responsável do ticket, passa a origem para tarefas e grava o evento', async () => {
        const res = await restoreDev(0);
        const view = await ok(res);
        expect(view.dev).toEqual({ name: 'Alex Souza', origin: 'tracker' });
        expect(view.version).toBe(1);
        const [event] = await events();
        expect(event).toMatchObject({
          actorId: teams.a.member.id,
          type: 'edited',
          origin: 'manual',
          data: { changes: [{ field: 'dev', from: 'Bia Lima', to: 'Alex Souza' }] },
        });
        // Já no automático: restaurar de novo não tem o que fazer.
        expect((await restoreDev(1)).status).toBe(409);
      });

      it('versão velha: 409 sem mudar nada', async () => {
        const res = await restoreDev(7);
        expect(res.status).toBe(409);
        expect(await row()).toMatchObject({ devName: 'Bia Lima', devOrigin: 'manual', version: 0 });
        expect(await events()).toEqual([]);
      });

      it('sem detectado: 409', async () => {
        await prisma.environment.update({
          where: { id: environment.id },
          data: { devDetected: null },
        });
        expect((await restoreDev(0)).status).toBe(409);
      });

      it('outra equipe não enxerga o ambiente', async () => {
        const res = await send(
          teams.b.member,
          'post',
          `/projects/${teams.a.project.slug}/environments/${environment.slug}/dev/restore`,
          { version: 0 },
        );
        expect(res.status).toBe(404);
      });

      it('corpo sem versão: 400', async () => {
        const res = await send(
          teams.a.member,
          'post',
          `/projects/${teams.a.project.slug}/environments/${environment.slug}/dev/restore`,
          {},
        );
        expect(res.status).toBe(400);
      });
    });
  });

  it('ticket com os três campos vazios sai como null', async () => {
    await prisma.environment.update({
      where: { id: environment.id },
      data: { ticketKey: 'ATL-1', ticketTitle: 'Algo', ticketStatus: 'Aberto' },
    });

    const view = await ok(await edit(body({ ticket: { key: ' ', title: '', status: null } })));

    expect(view.ticket).toBeNull();
  });

  it('um evento edited com as mudanças, o autor e o horário', async () => {
    await ok(
      await edit(
        body({
          usage: 'in_use',
          devName: 'Dev Acme',
          services: [withBranch(web, 'feat/x'), withBranch(api, null)],
        }),
      ),
    );

    const [event, ...others] = await events();

    expect(others).toEqual([]);
    expect(event).toMatchObject({
      type: 'edited',
      projectId: teams.a.project.id,
      environmentId: environment.id,
      actorId: teams.a.member.id,
      occurredAt: NOW,
      data: {
        changes: [
          { field: 'usage', from: 'free', to: 'in_use' },
          { field: 'dev', from: null, to: 'Dev Acme' },
          { field: 'branch', service: 'web', from: null, to: 'feat/x' },
          { field: 'deployedAt', service: 'web', from: null, to: NOW.toISOString() },
        ],
      },
    });
  });

  it('salvar sem mudança não incrementa a versão nem gera evento', async () => {
    const view = await ok(await edit(body()));

    expect(view.version).toBe(0);
    await expectNothingWritten();
    await expect(serviceRows()).resolves.toEqual([]);
  });

  it('o texto mantém a caixa e as pontas são aparadas', async () => {
    const view = await ok(
      await edit(
        body({
          ticket: { key: ' ac-1234 ', title: '  Título Livre ', status: null },
          devName: ' maria da Silva ',
          services: [withBranch(web, ' feat/AC-1234-x '), withBranch(api, null)],
        }),
      ),
    );

    expect(view.ticket).toMatchObject({ key: 'ac-1234', title: 'Título Livre' });
    expect(view.dev?.name).toBe('maria da Silva');
    expect(view.services[0]?.branch).toBe('feat/AC-1234-x');
    // A branch fica alinhada com o ticket: a chave aparada é a que o board compara.
    expect(view.consistency).toMatchObject({ total: 1, alinhados: 1, divergentes: [] });
  });

  it('version velha responde 409 VERSION_CONFLICT e não grava', async () => {
    await ok(await edit(body({ devName: 'Dev Acme' })));

    const stale = await edit(body({ version: 0, devName: 'Outra Pessoa' }));

    expect(stale.status).toBe(409);
    expect(apiErrorSchema.parse(stale.body)).toMatchObject(CONFLICT);
    await expect(row()).resolves.toMatchObject({ version: 1, devName: 'Dev Acme' });
    await expect(events()).resolves.toHaveLength(1);
  });

  it('version velha sem mudança também responde 409', async () => {
    await ok(await edit(body({ devName: 'Dev Acme' })));

    const stale = await edit(body({ version: 0, devName: 'Dev Acme' }));

    expect(stale.status).toBe(409);
    expect(apiErrorSchema.parse(stale.body)).toMatchObject(CONFLICT);
  });

  it('dois envios simultâneos com a mesma versão: um 200 e um 409', async () => {
    const responses = await Promise.all([
      edit(body({ devName: 'Primeira Pessoa' })),
      edit(body({ devName: 'Segunda Pessoa' }), teams.a.admin),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    await expect(events()).resolves.toHaveLength(1);
    await expect(row()).resolves.toMatchObject({ version: 1 });
  });

  it('serviceId de outro projeto responde 400, sem gravar linha nem evento', async () => {
    const other = await prisma.project.create({
      data: { teamId: teams.a.team.id, name: 'Outro', slug: 'outro' },
    });
    const foreign = await addService('billing', 0, other.id);

    const response = await edit(
      body({
        usage: 'in_use',
        services: [withBranch(web, 'feat/x'), withBranch(foreign, 'feat/y')],
      }),
    );

    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(response.body)).toMatchObject({
      code: 'VALIDATION',
      fields: { 'services.1.serviceId': 'Serviço não encontrado neste projeto.' },
    });
    await expectNothingWritten();
    await expect(serviceRows()).resolves.toEqual([]);
  });

  it('corpo inválido responde 400 com fields', async () => {
    const muitos = Array.from({ length: 51 }, (_, index) => ({
      serviceId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      branch: null,
      deployedAt: null,
    }));

    const longText = await edit(body({ devName: 'a'.repeat(81) }));
    const tooMany = await edit(body({ services: muitos }));
    const repeated = await edit(body({ services: [withBranch(web, null), withBranch(web, null)] }));
    const noVersion = await edit({ ...body(), version: undefined });

    for (const response of [longText, tooMany, repeated, noVersion]) {
      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({ code: 'VALIDATION' });
    }
    expect(Object.keys(apiErrorSchema.parse(longText.body).fields ?? {})).toEqual(['devName']);
    await expectNothingWritten();
  });

  describe('isolamento', () => {
    it('outra equipe, projeto arquivado, ambiente arquivado, de outro projeto e slug inválido', async () => {
      const other = await prisma.project.create({
        data: { teamId: teams.a.team.id, name: 'Outro', slug: 'outro' },
      });
      await prisma.environment.create({
        data: { projectId: other.id, name: 'Vega', slug: 'vega', type: 'internal' },
      });
      await addEnvironment('Antigo', 'antigo', { archivedAt: NOW });

      const attempts = [
        await edit(body(), teams.b.member),
        await edit(body(), teams.a.member, 'vega'),
        await edit(body(), teams.a.member, 'antigo'),
        await edit(body(), teams.a.member, 'nao-existe'),
        await edit(body(), teams.a.member, 'Slug_Invalido'),
      ];

      for (const response of attempts) expect(response.status).toBe(404);
      expect(apiErrorSchema.parse(attempts[1]?.body)).toMatchObject(NOT_FOUND);
      expect(apiErrorSchema.parse(attempts[2]?.body)).toMatchObject(NOT_FOUND);

      await prisma.project.update({ where: { id: other.id }, data: { archivedAt: NOW } });
      expect((await edit(body(), teams.a.member, 'vega', 'outro')).status).toBe(404);

      await expectNothingWritten();
      await expect(
        prisma.environment.findMany({ where: { version: { not: 0 } } }),
      ).resolves.toEqual([]);
    });
  });

  it('o board e a edição concordam', async () => {
    const view = await ok(
      await edit(
        body({
          usage: 'in_use',
          ticket: { key: 'ATL-12', title: 'Filtros', status: null },
          devName: 'Dev Acme',
          services: [withBranch(web, 'feat/ATL-12-x'), withBranch(api, 'main')],
        }),
      ),
    );

    const board = await send(teams.a.member, 'get', `/projects/${teams.a.project.slug}/board`);

    expect(board.status).toBe(200);
    expect(boardSchema.parse(board.body).environments).toEqual([view]);
  });
});
