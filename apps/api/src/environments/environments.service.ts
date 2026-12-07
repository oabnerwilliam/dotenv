import {
  type Change,
  createTicketExtractor,
  type EditEnvironment,
  ENVIRONMENT_LIMIT,
  type Environment,
  type EnvironmentInput,
  type EnvironmentView,
  diffEnvironment,
  resolveDeploys,
  slugSchema,
} from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { EventsService } from '../events/events.service';
import type { Prisma, Project } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { ENVIRONMENT_VIEW_INCLUDE, toView } from './environment-view';
import { environmentSlug } from './slug';

// Campo a campo: o que a tabela guardar a mais não vai junto na resposta.
const RESPONSE_FIELDS = {
  id: true,
  slug: true,
  name: true,
  type: true,
  pipelineEnvironment: true,
} satisfies Prisma.EnvironmentSelect;

const NAME_TAKEN = 'Já existe um ambiente com este nome.';
const VERSION_CONFLICT = 'Outra pessoa alterou este ambiente.';
const SERVICE_NOT_FOUND = 'Serviço não encontrado neste projeto.';

// O `teamId` de quem chama resolve o projeto (`findOwned`), e toda consulta de ambiente filtra
// pelo `projectId` obtido e por `archivedAt: null`.
@Injectable()
export class EnvironmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly events: EventsService,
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
   * Edita o cadastro. O endereço não muda, para não quebrar links. Não gera evento nem muda a
   * `version`, que pertence à edição dos dados do ambiente (uso, ticket, branches).
   */
  async update(
    teamId: string,
    projectSlug: string,
    slug: string,
    input: EnvironmentInput,
  ): Promise<Environment> {
    assertSlug(slug);

    return this.write(teamId, projectSlug, async (tx, projectId) => {
      const { id } = await findActive(tx, projectId, slug);
      await assertNameFree(tx, projectId, input.name, id);

      const [updated] = await tx.environment.updateManyAndReturn({
        where: { id, projectId, archivedAt: null },
        data: input,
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
      const resolved = resolveDeploys(before, input, now);
      const changes = diffEnvironment(before, resolved);
      if (changes.length === 0) return before;

      const { count } = await tx.environment.updateMany({
        where: { id: environment.id, projectId, archivedAt: null, version: environment.version },
        data: { ...environmentColumns(changes, resolved, now), version: { increment: 1 } },
      });
      // Defesa em profundidade: a trava do projeto já serializa, mas a gravação também confere.
      if (count === 0) throw versionConflict();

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

      await this.events.record(tx, {
        projectId,
        environmentId: environment.id,
        actorId: actor.userId,
        data: { type: 'edited', changes },
        occurredAt: now,
      });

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
   * Ponto onde entram as recusas de arquivar: lançar `CONFLICT` com a explicação para quem
   * arquiva. Hoje não há nenhuma. As histórias de reserva e de bloqueio implementam as delas
   * aqui, e reservar e bloquear precisam usar a mesma trava (`lockProject`): sem ela, uma reserva
   * poderia nascer entre esta conferência e o arquivamento.
   */
  async assertCanArchive(tx: Prisma.TransactionClient, environmentId: string): Promise<void> {
    // Os parâmetros ficam declarados para quem implementar a regra.
    void tx;
    void environmentId;
  }

  // Toda escrita é uma transação com o projeto travado: as conferências, a gravação e o evento
  // valem juntos.
  private async write<T>(
    teamId: string,
    projectSlug: string,
    work: (tx: Prisma.TransactionClient, projectId: string, project: Project) => Promise<T>,
  ): Promise<T> {
    const project = await this.projects.findOwned(teamId, projectSlug);
    const projectId = project.id;
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, teamId, projectId);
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

function versionConflict(): AppError {
  return new AppError('VERSION_CONFLICT', VERSION_CONFLICT);
}

// As colunas de `environments` que mudaram, cada grupo com a origem `manual`. O `usageSince` só
// anda quando o uso muda.
function environmentColumns(
  changes: Change[],
  input: EditEnvironment,
  now: Date,
): Prisma.EnvironmentUpdateManyMutationInput {
  const changed = (...fields: Change['field'][]) =>
    changes.some((change) => fields.includes(change.field));
  const data: Prisma.EnvironmentUpdateManyMutationInput = {};

  if (changed('usage')) {
    data.usage = input.usage;
    data.usageSince = now;
    data.usageOrigin = 'manual';
  }
  if (changed('ticketKey', 'ticketTitle', 'ticketStatus')) {
    data.ticketKey = input.ticket.key;
    data.ticketTitle = input.ticket.title;
    data.ticketStatus = input.ticket.status;
    data.ticketOrigin = 'manual';
  }
  if (changed('dev')) {
    data.devName = input.devName;
    data.devOrigin = 'manual';
  }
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

function environmentNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Ambiente não encontrado.');
}
