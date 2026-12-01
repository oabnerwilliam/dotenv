import {
  ENVIRONMENT_LIMIT,
  type Environment,
  type EnvironmentInput,
  slugSchema,
} from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { EventsService } from '../events/events.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { environmentSlug } from './slug';

// Campo a campo: o que a tabela guardar a mais não vai junto na resposta.
const RESPONSE_FIELDS = {
  id: true,
  slug: true,
  name: true,
  type: true,
  githubEnvironment: true,
} satisfies Prisma.EnvironmentSelect;

const NAME_TAKEN = 'Já existe um ambiente com este nome.';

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
      const active = await tx.environment.findMany({
        where: { projectId, archivedAt: null },
        select: { slug: true },
      });
      if (active.length >= ENVIRONMENT_LIMIT) {
        // Sem `fields`: não há campo do formulário que resolva.
        throw new AppError(
          'VALIDATION',
          `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`,
        );
      }
      await assertNameFree(tx, projectId, input.name);

      const slug = environmentSlug(input.name, new Set(active.map((other) => other.slug)));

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
    });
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
    work: (tx: Prisma.TransactionClient, projectId: string) => Promise<T>,
  ): Promise<T> {
    const { id: projectId } = await this.projects.findOwned(teamId, projectSlug);
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, teamId, projectId);
      return work(tx, projectId);
    });
  }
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

function environmentNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Ambiente não encontrado.');
}
