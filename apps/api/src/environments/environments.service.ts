import {
  type BlockInput,
  type Change,
  DISMISS_FORBIDDEN,
  type DismissDeployNoticeInput,
  createTicketExtractor,
  canRelease,
  canUse,
  type EditEnvironment,
  ENVIRONMENT_LIMIT,
  type Environment,
  type EnvironmentInput,
  type EnvironmentUpdate,
  type EnvironmentView,
  type Origin,
  diffEnvironment,
  dropOrphanStatus,
  expiresAtFor,
  needsDevToUse,
  type ReleaseInput,
  type ReserveInput,
  type RestoreDevInput,
  type RestoreServiceInput,
  resolveDeploys,
  restaurarDetectado,
  restaurarDev,
  slugSchema,
  type UnblockInput,
  type UseInput,
  USE_FORBIDDEN,
  USE_NEEDS_DEV,
} from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { withTimeout } from '../common/with-timeout';
import { EventsService } from '../events/events.service';
import { Prisma, type Project } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { TicketSyncService } from '../tickets/ticket-sync.service';
import { TicketsService } from '../tickets/tickets.service';
import { ticketFromBranches } from './branch-ticket';
import { deployStateColumns, toDeployState } from './deploy-state';
import { ENVIRONMENT_VIEW_INCLUDE, toView } from './environment-view';
import { ExpirationService } from './expiration.service';
import { forgetFeatureBranches, releasedColumns } from './release-columns';
import { environmentSlug } from './slug';

// Campo a campo: o que a tabela guardar a mais não vai junto na resposta.
const RESPONSE_FIELDS = {
  id: true,
  slug: true,
  name: true,
  type: true,
  pipelineEnvironment: true,
  settingsVersion: true,
} satisfies Prisma.EnvironmentSelect;

const NAME_TAKEN = 'Já existe um ambiente com este nome.';
const VERSION_CONFLICT = 'Outra pessoa alterou este ambiente.';
const SERVICE_NOT_FOUND = 'Serviço não encontrado neste projeto.';
const STATE_CHANGED = 'O ambiente mudou enquanto você decidia. Confira o estado atual.';
const RELEASE_FORBIDDEN = 'Só quem reservou ou um admin pode liberar esta reserva.';
const RESERVED_ARCHIVE = 'Este ambiente está reservado. Libere a reserva antes de arquivar.';
const BLOCKED_ARCHIVE = 'Este ambiente está bloqueado. Desbloqueie antes de arquivar.';
const TICKET_NOT_FOUND = 'Este ticket não foi encontrado no gerenciador de tarefas.';

// Quanto o "Usar" espera o título e o status do ticket que acabou de preencher (chore 08).
const USE_TICKET_WAIT_MS = 3_000;

// O ticket como será gravado, com a origem: `tracker` segue o gerenciador.
interface TicketToSave {
  key: string | null;
  title: string | null;
  status: string | null;
  // `pipeline` e `code`: o ticket que um deploy preencheu, devolvido sem mudança.
  origin: 'manual' | 'tracker' | 'pipeline' | 'code';
  // O ambiente já segue esta chave: os valores são os gravados, lidos fora da transação. Quem
  // grava sem conferir a versão (a reserva) não deve reescrevê-los: a consulta periódica pode
  // tê-los atualizado nesse meio-tempo.
  unchanged?: true;
}

// O `teamId` de quem chama resolve o projeto (`findOwned`), e toda consulta de ambiente filtra
// pelo `projectId` obtido e por `archivedAt: null`.
@Injectable()
export class EnvironmentsService {
  /** Prazo dessa espera. Os testes o encurtam. */
  useWaitMs = USE_TICKET_WAIT_MS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly events: EventsService,
    private readonly expiration: ExpirationService,
    private readonly tickets: TicketsService,
    private readonly ticketSync: TicketSyncService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Os ambientes ativos do projeto, por nome. */
  async list(teamId: string, projectSlug: string): Promise<Environment[]> {
    const { id: projectId } = await this.projects.findOwned(teamId, projectSlug);
    const environments = await this.prisma.environment.findMany({
      where: { projectId, archivedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: RESPONSE_FIELDS,
    });
    // Ordenado aqui, para valer o alfabeto do português qualquer que seja a configuração do banco.
    return environments.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  async create(actor: Actor, projectSlug: string, input: EnvironmentInput): Promise<Environment> {
    return this.write(actor.teamId, projectSlug, async (tx, projectId) => {
      // Com o projeto travado, ninguém cria um ambiente nem ocupa um endereço entre esta leitura e
      // a gravação. Os arquivados ficam de fora: não contam no limite e liberam o endereço.
      const taken = await activeSlugs(tx, projectId, 1);
      return this.insert(tx, actor, projectId, input, taken);
    });
  }

  /**
   * Cria vários de uma vez (importação da plataforma): tudo ou nada. O limite vale para o total, e
   * cada ambiente gera o seu evento, como no cadastro manual.
   */
  async createMany(
    actor: Actor,
    projectSlug: string,
    inputs: EnvironmentInput[],
  ): Promise<Environment[]> {
    return this.write(actor.teamId, projectSlug, async (tx, projectId) => {
      const taken = await activeSlugs(tx, projectId, inputs.length);
      const created: Environment[] = [];
      for (const input of inputs) {
        created.push(await this.insert(tx, actor, projectId, input, taken));
      }
      return created;
    });
  }

  private async insert(
    tx: Prisma.TransactionClient,
    actor: Actor,
    projectId: string,
    input: EnvironmentInput,
    taken: Set<string>,
  ): Promise<Environment> {
    await assertNameFree(tx, projectId, input.name);
    const slug = environmentSlug(input.name, taken);
    taken.add(slug);

    const created = await tx.environment.create({
      data: { ...input, projectId, slug },
      select: RESPONSE_FIELDS,
    });
    await this.events.record(tx, {
      projectId,
      environmentId: created.id,
      actorId: actor.userId,
      data: { type: 'environment_created' },
      occurredAt: this.clock.now(),
    });
    return created;
  }

  /**
   * Edita o cadastro (nome, tipo e ambiente no pipeline). O endereço não muda, para não quebrar
   * links, e não gera evento. Só grava se `version` for a que a pessoa viu;
   * senão responde 409, mesmo que ela não mude nada. A contagem é a do cadastro, não a `version`
   * da edição dos dados (`editDetails`): as duas edições não se recusam entre si.
   */
  async update(
    teamId: string,
    projectSlug: string,
    slug: string,
    input: EnvironmentUpdate,
  ): Promise<Environment> {
    assertSlug(slug);
    const { version, ...fields } = input;

    return this.write(teamId, projectSlug, async (tx, projectId) => {
      const { id, settingsVersion } = await findActive(tx, projectId, slug);
      // Com o projeto travado, ninguém grava entre esta conferência e a gravação abaixo.
      if (settingsVersion !== version) throw versionConflict();
      await assertNameFree(tx, projectId, fields.name, id);

      const [updated] = await tx.environment.updateManyAndReturn({
        where: { id, projectId, archivedAt: null, settingsVersion: version },
        data: { ...fields, settingsVersion: { increment: 1 } },
        select: RESPONSE_FIELDS,
      });
      if (!updated) throw environmentNotFound();
      return updated;
    });
  }

  /**
   * Edição manual dos dados do ambiente (uso, ticket, Dev, QA, branches e deploys). Protegida por
   * `version` (ADR 0006): quem enviou uma versão velha recebe 409, mesmo que não mude nada. Sem
   * mudança real, devolve o ambiente como está, sem gravar, sem evento e sem mexer na versão.
   */
  async editDetails(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: EditEnvironment,
  ): Promise<EnvironmentView> {
    assertSlug(slug);
    // Antes da transação: a consulta à plataforma não segura a trava do projeto.
    const ticket = await this.ticketToSave(
      actor.teamId,
      projectSlug,
      slug,
      input.ticket,
      'ticket.key',
    );
    const sent: EditEnvironment = {
      ...input,
      ticket: { ...input.ticket, key: ticket.key, title: ticket.title, status: ticket.status },
    };

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const environment = await tx.environment.findFirst({
        where: { projectId, slug, archivedAt: null },
        include: ENVIRONMENT_VIEW_INCLUDE,
      });
      if (!environment) throw environmentNotFound();
      // Com o projeto travado, ninguém grava entre esta conferência e a gravação abaixo.
      if (environment.version !== input.version) throw versionConflict();

      // Só serviços deste projeto: o banco não impede ligar ambiente e serviço de projetos
      // diferentes, então a conferência é daqui.
      const services = await tx.service.findMany({
        where: { projectId },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, baseBranch: true, order: true },
      });
      const known = new Set(services.map((service) => service.id));
      const unknown = input.services.findIndex((service) => !known.has(service.serviceId));
      if (unknown >= 0) {
        const message = SERVICE_NOT_FOUND;
        throw new AppError('VALIDATION', message, { [`services.${unknown}.serviceId`]: message });
      }

      const now = this.clock.now();
      const viewProject = {
        ticketRegex: project.ticketRegex,
        validateConsistency: project.validateConsistency,
        services,
        extractTicket: createTicketExtractor(project.ticketRegex),
      };
      const before = toView(environment, viewProject, now);
      const resolved = dropOrphanStatus(before, resolveDeploys(before, sent, now));
      // "Em uso exige Dev": só na passagem de livre para em uso (quem já estava em uso sem Dev salva).
      if (needsDevToUse(before.usage, resolved.usage, resolved.devName)) {
        throw new AppError('VALIDATION', USE_NEEDS_DEV, { devName: USE_NEEDS_DEV });
      }
      const changes = diffEnvironment(before, resolved);
      // Ligar ou desligar o mesmo ticket muda só a origem: grava, mas não é uma mudança visível.
      const originChanged = environment.ticketOrigin !== ticket.origin;
      if (changes.length === 0 && !originChanged) return before;

      const { count } = await tx.environment.updateMany({
        where: { id: environment.id, projectId, archivedAt: null, version: environment.version },
        data: {
          ...environmentColumns(changes, resolved, ticket.origin, originChanged, now, {
            devOrigin: environment.devOrigin,
            devDetected: environment.devDetected,
            ticketKey: environment.ticketKey,
          }),
          version: { increment: 1 },
        },
      });
      // Defesa em profundidade: a trava do projeto já serializa, mas a gravação também confere.
      if (count === 0) throw versionConflict();
      if (resolved.usage === 'free' && changes.some((change) => change.field === 'usage')) {
        await forgetFeatureBranches(tx, environment.id);
      }

      for (const service of changedServices(changes, before)) {
        const sent = resolved.services.find((candidate) => candidate.serviceId === service);
        if (!sent) continue;
        const data = {
          branch: sent.branch,
          deployedAt: sent.deployedAt ? new Date(sent.deployedAt) : null,
          branchOrigin: 'manual' as const,
        };
        await tx.environmentService.upsert({
          where: { environmentId_serviceId: { environmentId: environment.id, serviceId: service } },
          create: { environmentId: environment.id, serviceId: service, ...data },
          update: data,
        });
      }

      if (changes.length > 0) {
        await this.events.record(tx, {
          projectId,
          environmentId: environment.id,
          actorId: actor.userId,
          data: { type: 'edited', changes },
          occurredAt: now,
        });
      }

      const saved = await tx.environment.findFirstOrThrow({
        where: { id: environment.id, projectId },
        include: ENVIRONMENT_VIEW_INCLUDE,
      });
      return toView(saved, viewProject, now);
    });
  }

  /** Arquivar não apaga: o histórico continua, e o nome e o endereço ficam livres. */
  async archive(actor: Actor, projectSlug: string, slug: string): Promise<Environment> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId) => {
      const environment = await findActive(tx, projectId, slug);
      await this.assertCanArchive(tx, environment.id);

      const now = this.clock.now();
      const { count } = await tx.environment.updateMany({
        where: { id: environment.id, projectId, archivedAt: null },
        data: { archivedAt: now },
      });
      if (count === 0) throw environmentNotFound();
      await this.events.record(tx, {
        projectId,
        environmentId: environment.id,
        actorId: actor.userId,
        data: { type: 'environment_archived' },
        occurredAt: now,
      });
      return environment;
    });
  }

  /**
   * Ponto das recusas de arquivar: lança `CONFLICT` com a explicação para quem arquiva. Reservar e
   * bloquear usam a mesma trava (`lockProject`): sem ela, uma reserva poderia nascer entre esta
   * conferência e o arquivamento.
   */
  async assertCanArchive(tx: Prisma.TransactionClient, environmentId: string): Promise<void> {
    const open = await tx.reservation.findFirst({
      where: { environmentId, endedAt: null },
      select: { id: true },
    });
    if (open) throw new AppError('CONFLICT', RESERVED_ARCHIVE);

    const blocked = await tx.block.findFirst({
      where: { environmentId, endedAt: null },
      select: { id: true },
    });
    if (blocked) throw new AppError('CONFLICT', BLOCKED_ARCHIVE);
  }

  /**
   * Reserva um ambiente livre, em nome de quem pediu. O ticket informado passa a ser o do
   * ambiente. A segunda de duas reservas simultâneas recebe `STATE_CHANGED`: a trava do projeto as
   * serializa e o índice único parcial é a garantia do banco.
   */
  async reserve(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: ReserveInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);
    // Antes da transação: a consulta à plataforma não segura a trava do projeto.
    const ticket = await this.ticketToSave(
      actor.teamId,
      projectSlug,
      slug,
      { key: input.ticketKey, title: input.ticketTitle, status: null, linked: input.ticketLinked },
      'ticketKey',
    );

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      if (view.status !== 'livre') throw stateChanged();

      const now = this.clock.now();
      const expiresAt = expiresAtFor(input.duration, now);
      try {
        await tx.reservation.create({
          data: {
            environmentId: view.id,
            userId: actor.userId,
            expiresAt,
            note: input.note,
            createdAt: now,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw stateChanged();
        }
        throw error;
      }

      // O mesmo ticket ligado não é reescrito (a consulta periódica pode tê-lo atualizado), se
      // ninguém o trocou desde a leitura de fora da transação; trocado, grava o que foi lido.
      const kept =
        ticket.unchanged && view.ticket?.origin === 'tracker' && view.ticket.key === ticket.key;
      const hasTicket = !kept && (ticket.key !== null || ticket.title !== null);
      await tx.environment.update({
        where: { id: view.id },
        data: {
          version: { increment: 1 },
          ...(hasTicket
            ? {
                ticketKey: ticket.key,
                ticketTitle: ticket.title,
                ticketStatus: ticket.status,
                ticketOrigin: ticket.origin,
              }
            : {}),
        },
      });
      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: {
          type: 'reserved',
          expiresAt: expiresAt?.toISOString() ?? null,
          ticketKey: ticket.key ?? view.ticket?.key ?? null,
          note: input.note,
        },
        occurredAt: now,
      });
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  /**
   * Libera a reserva (quem reservou ou um admin) ou o uso manual (qualquer membro). A pessoa diz
   * qual reserva e qual versão viu: se algo mudou desde então, recebe `STATE_CHANGED` e a tela
   * se atualiza.
   */
  async release(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: ReleaseInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      const reservation = view.reservation;

      // Bloqueado não se libera, nem a reserva nem o uso que ficam por baixo: o 409 vem antes de
      // qualquer outra conferência.
      if (view.status === 'bloqueado') throw stateChanged();
      if (input.version !== view.version) throw stateChanged();
      if (input.expectedReservationId !== (reservation?.id ?? null)) throw stateChanged();
      // Sem reserva, só o uso manual pode ser liberado.
      if (!reservation && view.status !== 'uso') throw stateChanged();
      if (!canRelease(view, actor)) throw new AppError('FORBIDDEN', RELEASE_FORBIDDEN);

      const now = this.clock.now();
      if (reservation) {
        const { count } = await tx.reservation.updateMany({
          where: { id: reservation.id, endedAt: null },
          data: { endedAt: now, endedById: actor.userId, endReason: 'released' },
        });
        if (count === 0) throw stateChanged();
      }
      await tx.environment.update({ where: { id: view.id }, data: releasedColumns(now) });
      await forgetFeatureBranches(tx, view.id);
      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: { type: 'released', kind: reservation ? 'reservation' : 'usage', note: input.note },
        occurredAt: now,
      });
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  /**
   * Marca o ambiente "em uso" (livre ou reservado). A pessoa diz qual reserva e qual versão viu:
   * se algo mudou desde então, recebe `STATE_CHANGED`. Num ambiente reservado, a reserva acaba no
   * mesmo passo e ticket, Dev e QA ficam. Se o ambiente não tem ticket, ele vem das branches.
   *
   * "Em uso exige Dev" vale para o livre. No reservado (história 25), o Dev vazio é o responsável
   * do ticket no gerenciador; sem resposta, o ambiente entra em uso sem Dev.
   *
   * O ticket das branches ligado ao gerenciador volta já com título e status, se a plataforma
   * responder em até `useWaitMs`; senão, só com a chave, e a busca continua em segundo plano.
   */
  async use(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: UseInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);
    // Antes da transação: a consulta à plataforma não segura a trava do projeto.
    const owned = await this.projects.findOwned(actor.teamId, projectSlug);
    const followsTracker = await this.tickets.followsTracker(
      actor.teamId,
      owned.trackerConnectionId,
    );
    const assignee = await this.assigneeForUse(actor, owned, slug);

    const done = await this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      const reservation = view.reservation;

      // Bloqueado e já em uso não têm o que usar; o 409 vem antes de qualquer outra conferência.
      if (view.status === 'bloqueado' || view.status === 'uso') throw stateChanged();
      if (input.version !== view.version) throw stateChanged();
      if (input.expectedReservationId !== (reservation?.id ?? null)) throw stateChanged();
      if (!canUse(view, actor)) throw new AppError('FORBIDDEN', USE_FORBIDDEN);
      if (!reservation && needsDevToUse('free', 'in_use', view.dev?.name)) {
        throw new AppError('VALIDATION', USE_NEEDS_DEV, { devName: USE_NEEDS_DEV });
      }

      const now = this.clock.now();
      if (reservation) {
        const { count } = await tx.reservation.updateMany({
          where: { id: reservation.id, endedAt: null },
          data: { endedAt: now, endedById: actor.userId, endReason: 'used' },
        });
        if (count === 0) throw stateChanged();
      }

      // Com o projeto travado: `project` foi lido antes, e as regras podem ter sido salvas depois.
      const options = await tx.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { autoFillTicket: true, autoFollowAssignee: true },
      });
      // O ticket das branches só entra com o ambiente sem ticket (regra da história 19) e com a opção
      // ligada (história 26).
      const key = options.autoFillTicket ? keyFromBranches(view, project.ticketRegex) : null;
      // O responsável só vale se o Dev segue vazio e o ticket ainda é o que foi perguntado.
      const answered =
        !view.dev && assignee && assignee.key === (view.ticket?.key ?? key) ? assignee.name : null;
      const dev = options.autoFollowAssignee ? answered : null;
      // Só o ticket que segue o gerenciador tem responsável "detectado". Num ticket digitado à mão o
      // nome entra como manual: ninguém o atualizaria depois.
      const ticketOrigin = key ? (followsTracker ? 'tracker' : 'manual') : view.ticket?.origin;
      const following = ticketOrigin === 'tracker';
      // Com "Dev acompanha o responsável" desligado o nome fica só como detectado, e a tela oferece
      // "Restaurar" (história 26).
      const suggested = !options.autoFollowAssignee && following ? answered : null;
      await tx.environment.update({
        where: { id: view.id },
        data: {
          usage: 'in_use',
          usageSince: now,
          usageOrigin: 'manual',
          version: { increment: 1 },
          ...(key ? { ticketKey: key, ticketOrigin } : {}),
          ...(dev
            ? {
                devName: dev,
                devDetected: following ? dev : null,
                devOrigin: following ? 'tracker' : 'manual',
              }
            : {}),
          ...(suggested ? { devDetected: suggested, devOrigin: 'manual' } : {}),
        },
      });
      // Rede de segurança da busca abaixo: a consulta periódica lê o projeto na próxima volta.
      if (key && followsTracker) {
        await tx.project.update({ where: { id: projectId }, data: { ticketsTriedAt: null } });
      }
      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: {
          type: 'used',
          kind: reservation ? 'reservation' : 'free',
          ...(key ? { ticketKey: key } : {}),
        },
        occurredAt: now,
      });
      // A origem do evento diz de onde veio o nome: do gerenciador. 1 ms depois, para o Histórico
      // mostrar o uso antes.
      if (dev) {
        await this.events.record(tx, {
          projectId,
          environmentId: view.id,
          actorId: null,
          data: { type: 'edited', changes: [{ field: 'dev', from: null, to: dev }] },
          origin: 'tracker',
          occurredAt: new Date(now.getTime() + 1),
        });
      }
      return {
        view: (await this.loadView(tx, projectId, project, slug)).view,
        filled: key && followsTracker ? view.id : null,
      };
    });
    if (!done.filled) return done.view;

    // Depois do commit. `readFilled` nunca lança: o `catch` é só o prazo estourado.
    const reading = this.ticketSync.readFilled(actor.teamId, owned.id, [done.filled]);
    await withTimeout(reading, this.useWaitMs).catch(() => undefined);
    // O "Usar" já está gravado: se a releitura falhar (arquivado nesse meio-tempo), vale o que ele
    // gravou.
    return this.loadView(this.prisma, owned.id, owned, slug).then(
      (fresh) => fresh.view,
      () => done.view,
    );
  }

  // O responsável do ticket para o "Usar" num reservado sem Dev, com a chave perguntada. `null`
  // quando não há o que perguntar (ou a quem: quem não pode usar não faz a API consultar) e quando
  // a plataforma não responde. A conferência de verdade é a de dentro da transação.
  private async assigneeForUse(
    actor: Actor,
    project: Project,
    slug: string,
  ): Promise<{ key: string; name: string } | null> {
    const { view } = await this.loadView(this.prisma, project.id, project, slug);
    if (!view.reservation || view.dev || !canUse(view, actor)) return null;
    const fromBranches = project.autoFillTicket ? keyFromBranches(view, project.ticketRegex) : null;
    const key = view.ticket?.key ?? fromBranches;
    if (!key) return null;
    const lookup = await this.tickets.lookup(actor.teamId, project.trackerConnectionId, key);
    if (!('found' in lookup) || !lookup.found || !lookup.assignee) return null;
    return { key, name: lookup.assignee };
  }

  /**
   * "Foi engano": dispensa o aviso de deploy em ambiente reservado. Guarda a hora do deploy que a
   * pessoa viu, para um mais novo trazer o aviso de volta. Quem pode é quem pode usar. Nenhum dado
   * do ambiente muda, então a `version` também não.
   */
  async dismissDeployNotice(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: DismissDeployNoticeInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      const { reservation, reservedDeployAt } = view;

      // Sem aviso já cobre o que não está reservado (`reservedDeployAt` é `null`).
      if (!reservation || !reservedDeployAt) throw stateChanged();
      if (input.expectedReservationId !== reservation.id) throw stateChanged();
      if (Date.parse(input.deployAt) !== Date.parse(reservedDeployAt)) throw stateChanged();
      if (!canUse(view, actor)) throw new AppError('FORBIDDEN', DISMISS_FORBIDDEN);

      const { count } = await tx.reservation.updateMany({
        where: { id: reservation.id, endedAt: null },
        data: { deployNoticeDismissedAt: new Date(reservedDeployAt) },
      });
      if (count === 0) throw stateChanged();

      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: { type: 'deploy_notice_dismissed' },
        occurredAt: this.clock.now(),
      });
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  /**
   * Bloqueia o ambiente, esteja livre, reservado ou em uso. A reserva e o uso ficam por baixo,
   * como estavam: nenhum dado do ambiente muda, então a `version` também não. O segundo de dois
   * bloqueios simultâneos recebe `STATE_CHANGED`: a trava do projeto os serializa e o índice único
   * parcial é a garantia do banco.
   */
  async block(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: BlockInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      if (view.status === 'bloqueado') throw stateChanged();

      const now = this.clock.now();
      try {
        await tx.block.create({
          data: {
            environmentId: view.id,
            userId: actor.userId,
            reason: input.reason,
            description: input.description,
            forecast: input.forecast ? new Date(input.forecast) : null,
            createdAt: now,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw stateChanged();
        }
        throw error;
      }

      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: { type: 'blocked', reason: input.reason, description: input.description },
        occurredAt: now,
      });
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  /**
   * Encerra o bloqueio que a pessoa viu e devolve o ambiente ao status que estava por baixo
   * (reserva ainda válida, uso ou livre). Se o bloqueio já não é o aberto, `STATE_CHANGED`.
   */
  async unblock(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: UnblockInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      if (!view.block || view.block.id !== input.expectedBlockId) throw stateChanged();

      const now = this.clock.now();
      const { count } = await tx.block.updateMany({
        where: { id: view.block.id, endedAt: null },
        data: { endedAt: now, endedById: actor.userId },
      });
      if (count === 0) throw stateChanged();

      await this.events.record(tx, {
        projectId,
        environmentId: view.id,
        actorId: actor.userId,
        data: { type: 'unblocked' },
        occurredAt: now,
      });
      const after = (await this.loadView(tx, projectId, project, slug)).view;
      // O que ficou por baixo era livre: a branch lembrada é de um uso que já acabou (ADR 0017).
      if (after.status === 'livre') await forgetFeatureBranches(tx, view.id);
      return after;
    });
  }

  /**
   * "Restaurar" um serviço editado à mão: a branch e a data voltam ao último deploy observado e a
   * origem passa para a fonte dele, que volta a atualizar o serviço sozinha. Qualquer membro pode,
   * como editar. Se o ambiente mudou desde que a pessoa o viu (outra `version`), ou se o serviço
   * não está mais em manual com um detectado, `STATE_CHANGED`.
   */
  async restoreService(
    actor: Actor,
    projectSlug: string,
    slug: string,
    serviceId: string,
    input: RestoreServiceInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);
    // O id vem da URL: o que não é um uuid nem chega ao banco.
    if (!z.guid().safeParse(serviceId).success) throw serviceNotFound();

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const { view } = await this.loadView(tx, projectId, project, slug);
      const service = view.services.find((candidate) => candidate.serviceId === serviceId);
      if (!service) throw serviceNotFound();
      if (input.version !== view.version) throw stateChanged();

      const row = await tx.environmentService.findUnique({
        where: { environmentId_serviceId: { environmentId: view.id, serviceId } },
      });
      const before = toDeployState(row);
      const restored = before.origin === 'manual' ? restaurarDetectado(before, service.name) : null;
      if (!restored) throw stateChanged();

      const columns = deployStateColumns(restored.state);
      await tx.environmentService.update({
        where: { environmentId_serviceId: { environmentId: view.id, serviceId } },
        data: columns,
      });
      const now = this.clock.now();
      await tx.environment.update({ where: { id: view.id }, data: { version: { increment: 1 } } });
      if (restored.changes.length > 0) {
        await this.events.record(tx, {
          projectId,
          environmentId: view.id,
          actorId: actor.userId,
          data: { type: 'edited', changes: restored.changes },
          occurredAt: now,
        });
      }
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  /**
   * "Restaurar" o Dev editado à mão: ele volta ao responsável do ticket e a origem passa para
   * tarefas, que volta a atualizá-lo sozinha. Mesmas regras do restaurar de serviço: qualquer
   * membro pode, e `STATE_CHANGED` se o ambiente mudou ou se não há mais o que restaurar.
   */
  async restoreDev(
    actor: Actor,
    projectSlug: string,
    slug: string,
    input: RestoreDevInput,
  ): Promise<EnvironmentView> {
    assertSlug(slug);

    return this.write(actor.teamId, projectSlug, async (tx, projectId, project) => {
      const environment = await tx.environment.findFirst({
        where: { projectId, slug, archivedAt: null },
        select: { id: true, version: true, devName: true, devOrigin: true, devDetected: true },
      });
      if (!environment) throw environmentNotFound();
      if (input.version !== environment.version) throw stateChanged();

      const restored = restaurarDev({
        name: environment.devName,
        origin: environment.devOrigin,
        detected: environment.devDetected,
      });
      if (!restored) throw stateChanged();

      await tx.environment.update({
        where: { id: environment.id },
        data: {
          devName: restored.state.name,
          devOrigin: restored.state.origin,
          version: { increment: 1 },
        },
      });
      await this.events.record(tx, {
        projectId,
        environmentId: environment.id,
        actorId: actor.userId,
        data: { type: 'edited', changes: restored.changes },
        occurredAt: this.clock.now(),
      });
      return (await this.loadView(tx, projectId, project, slug)).view;
    });
  }

  // O ambiente ativo como a tela o vê. Numa escrita, chamar com o projeto travado.
  private async loadView(
    tx: Prisma.TransactionClient,
    projectId: string,
    project: Project,
    slug: string,
  ): Promise<{ view: EnvironmentView }> {
    const environment = await tx.environment.findFirst({
      where: { projectId, slug, archivedAt: null },
      include: ENVIRONMENT_VIEW_INCLUDE,
    });
    if (!environment) throw environmentNotFound();
    const services = await tx.service.findMany({
      where: { projectId },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, baseBranch: true, order: true },
    });
    const view = toView(
      environment,
      {
        ticketRegex: project.ticketRegex,
        validateConsistency: project.validateConsistency,
        services,
        extractTicket: createTicketExtractor(project.ticketRegex),
      },
      this.clock.now(),
    );
    return { view };
  }

  // Toda escrita é uma transação com o projeto travado: as conferências, a gravação e o evento
  // valem juntos.
  /**
   * O ticket a gravar. Digitado: como veio, `manual` (o que veio de um deploy e chegou igual
   * mantém a origem). Escolhido na busca (`linked`): o que a
   * plataforma diz, lido fora da transação; se o ambiente já segue a mesma chave, mantém o gravado
   * sem consultar. Plataforma fora do ar não impede a ação: fica ligado com o que a tela mandou, e
   * a consulta periódica corrige. Sem conexão de tarefas com leitura, vira `manual`. `field` é o
   * campo da chave no corpo, para o erro de ticket inexistente.
   */
  private async ticketToSave(
    teamId: string,
    projectSlug: string,
    slug: string,
    sent: { key: string | null; title: string | null; status: string | null; linked: boolean },
    field: string,
  ): Promise<TicketToSave> {
    const manual: TicketToSave = {
      key: sent.key,
      title: sent.title,
      status: sent.status,
      origin: 'manual',
    };
    // Sem chave não há ticket a conferir.
    if (!sent.key) return manual;
    const project = await this.projects.findOwned(teamId, projectSlug);
    const stored = await this.prisma.environment.findFirst({
      where: { projectId: project.id, slug, archivedAt: null },
      select: { ticketKey: true, ticketTitle: true, ticketStatus: true, ticketOrigin: true },
    });

    if (!sent.linked) {
      // O ticket que um deploy preencheu (história 19) e voltou igual, sem ligação: a pessoa não
      // mexeu nele, e ele continua com a origem da fonte. Qualquer diferença o passa a manual.
      const untouched =
        (stored?.ticketOrigin === 'pipeline' || stored?.ticketOrigin === 'code') &&
        stored.ticketKey === sent.key &&
        stored.ticketTitle === sent.title &&
        stored.ticketStatus === sent.status;
      return untouched ? { ...manual, origin: stored.ticketOrigin } : manual;
    }

    if (stored?.ticketOrigin === 'tracker' && stored.ticketKey === sent.key) {
      return {
        key: stored.ticketKey,
        title: stored.ticketTitle,
        status: stored.ticketStatus,
        origin: 'tracker',
        unchanged: true,
      };
    }

    const lookup = await this.tickets.lookup(teamId, project.trackerConnectionId, sent.key);
    if ('found' in lookup) {
      if (!lookup.found) {
        throw new AppError('VALIDATION', TICKET_NOT_FOUND, { [field]: TICKET_NOT_FOUND });
      }
      const { key, title, status } = lookup.found;
      return { key, title: title || null, status, origin: 'tracker' };
    }
    return lookup.unavailable === 'failed' ? { ...manual, origin: 'tracker' } : manual;
  }

  private async write<T>(
    teamId: string,
    projectSlug: string,
    work: (tx: Prisma.TransactionClient, projectId: string, project: Project) => Promise<T>,
  ): Promise<T> {
    const project = await this.projects.findOwned(teamId, projectSlug);
    const projectId = project.id;
    // Fora da transação da ação: se ela for recusada (409), o encerramento da reserva vencida e o
    // evento dele continuam gravados.
    await this.expiration.expireDue({ projectId });
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, teamId, projectId);
      // De novo com o projeto travado, para a reserva que venceu entre as duas chamadas.
      await this.expiration.expireDueIn(tx, { projectId });
      return work(tx, projectId, project);
    });
  }
}

/**
 * Os endereços dos ambientes ativos. Recusa se `adding` ambientes novos passariam do limite.
 * Chamar com o projeto travado.
 */
async function activeSlugs(
  tx: Prisma.TransactionClient,
  projectId: string,
  adding: number,
): Promise<Set<string>> {
  const active = await tx.environment.findMany({
    where: { projectId, archivedAt: null },
    select: { slug: true },
  });
  if (active.length + adding > ENVIRONMENT_LIMIT) {
    // Sem `fields`: não há campo do formulário que resolva.
    throw new AppError(
      'VALIDATION',
      `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`,
    );
  }
  return new Set(active.map((other) => other.slug));
}

// O ticket que as branches do ambiente indicam para gravar nele.
function keyFromBranches(view: EnvironmentView, ticketRegex: string): string | null {
  return ticketFromBranches(
    {
      key: view.ticket?.key ?? null,
      title: view.ticket?.title ?? null,
      status: view.ticket?.status ?? null,
    },
    view.services,
    ticketRegex,
  );
}

// O endereço vem da URL. O que não é um slug nem chega ao banco (um `%00` viraria erro 500).
function assertSlug(slug: string): void {
  if (!slugSchema.safeParse(slug).success) throw environmentNotFound();
}

async function findActive(
  tx: Prisma.TransactionClient,
  projectId: string,
  slug: string,
): Promise<Environment> {
  const environment = await tx.environment.findFirst({
    where: { projectId, slug, archivedAt: null },
    select: RESPONSE_FIELDS,
  });
  if (!environment) throw environmentNotFound();
  return environment;
}

/** `exceptId` é o ambiente em edição, que pode mudar a caixa do próprio nome. */
async function assertNameFree(
  tx: Prisma.TransactionClient,
  projectId: string,
  name: string,
  exceptId: string | null = null,
): Promise<void> {
  // SQL próprio, com a mesma conta do índice único. O `mode: 'insensitive'` do Prisma usa `ILIKE`,
  // em que `%` e `_` são curingas. Tudo vai como parâmetro.
  const taken = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "environments"
    WHERE "project_id" = ${projectId}::uuid
      AND "archived_at" IS NULL
      AND lower("name") = lower(${name})
      AND "id" IS DISTINCT FROM ${exceptId}::uuid
    LIMIT 1
  `;
  if (taken.length > 0) throw new AppError('CONFLICT', NAME_TAKEN, { name: NAME_TAKEN });
}

function stateChanged(): AppError {
  return new AppError('STATE_CHANGED', STATE_CHANGED);
}

function versionConflict(): AppError {
  return new AppError('VERSION_CONFLICT', VERSION_CONFLICT);
}

// As colunas de `environments` que mudaram, cada grupo com a origem `manual`, menos o ticket, que
// leva a sua (`tracker` quando segue o gerenciador). O `usageSince` só anda quando o uso muda.
function environmentColumns(
  changes: Change[],
  input: EditEnvironment,
  ticketOrigin: TicketToSave['origin'],
  ticketOriginChanged: boolean,
  now: Date,
  stored: { devOrigin: Origin; devDetected: string | null; ticketKey: string | null },
): Prisma.EnvironmentUpdateManyMutationInput {
  const changed = (...fields: Change['field'][]) =>
    changes.some((change) => fields.includes(change.field));
  const data: Prisma.EnvironmentUpdateManyMutationInput = {};

  if (changed('usage')) {
    data.usage = input.usage;
    data.usageSince = now;
    data.usageOrigin = 'manual';
  }
  if (ticketOriginChanged || changed('ticketKey', 'ticketTitle', 'ticketStatus')) {
    data.ticketKey = input.ticket.key;
    data.ticketTitle = input.ticket.title;
    data.ticketStatus = input.ticket.status;
    data.ticketOrigin = ticketOrigin;
  }
  const following = ticketOrigin === 'tracker';
  // Outro ticket: o responsável detectado era do anterior. Ele é esquecido, e o Dev que o seguia
  // volta a vazio até a consulta ler o novo (um Dev escolhido nesta edição vale como está).
  const ticketSwapped = following && changed('ticketKey') && stored.ticketKey !== null;
  const knownDetected = ticketSwapped ? null : stored.devDetected;
  if (ticketSwapped && stored.devDetected !== null) data.devDetected = null;
  if (ticketSwapped && !changed('dev') && stored.devOrigin === 'tracker') {
    data.devName = null;
    data.devOrigin = 'manual';
  }
  if (changed('dev')) {
    data.devName = input.devName;
    // Escolher o próprio responsável do ticket volta a seguir o ticket; qualquer outro valor,
    // inclusive apagar, é manual.
    data.devOrigin =
      following && input.devName !== null && input.devName === knownDetected ? 'tracker' : 'manual';
  } else if (!following && stored.devOrigin === 'tracker') {
    // O ticket deixou de seguir o gerenciador: o Dev fica como está, mas não segue mais ninguém.
    data.devOrigin = 'manual';
  }
  // O detectado é do ticket que segue o gerenciador; sem ele não há de onde vir.
  if (!following && stored.devDetected !== null) data.devDetected = null;
  if (changed('qa')) {
    data.qaName = input.qaName;
    data.qaOrigin = 'manual';
  }
  return data;
}

// Os serviços com branch ou data alterada, pelo nome que o diff traz.
function changedServices(changes: Change[], before: EnvironmentView): string[] {
  const names = new Set(changes.flatMap((change) => (change.service ? [change.service] : [])));
  return before.services.filter((service) => names.has(service.name)).map((s) => s.serviceId);
}

function serviceNotFound(): AppError {
  return new AppError('NOT_FOUND', SERVICE_NOT_FOUND);
}

function environmentNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Ambiente não encontrado.');
}
