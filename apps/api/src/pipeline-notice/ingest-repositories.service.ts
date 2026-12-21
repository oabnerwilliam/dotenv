import {
  type AddIngestRepository,
  INGEST_REPOSITORIES_MAX,
  type IngestRepository,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { ProviderRegistry } from '../adapters/registry';
import { assertStillAdmin } from '../auth/assert-still-admin';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';

export const REPOSITORY_FIELDS = {
  id: true,
  provider: true,
  name: true,
  createdAt: true,
  lastUsedAt: true,
  externalId: true,
} satisfies Prisma.IngestRepositorySelect;

type RepositoryRow = Prisma.IngestRepositoryGetPayload<{ select: typeof REPOSITORY_FIELDS }>;

const NAME_EXAMPLE = 'Informe o repositório como dono/nome, por exemplo acme/atlas-api.';
const ALREADY_THERE = 'Este repositório já está autorizado neste projeto.';

// Os repositórios que o admin autoriza a avisar o projeto pela identidade do job. Escrita só de
// admin, sempre com o projeto travado (como gerar o token). O log traz só ids.
@Injectable()
export class IngestRepositoriesService {
  private readonly logger = new Logger(IngestRepositoriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly registry: ProviderRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async add(actor: Actor, slug: string, input: AddIngestRepository): Promise<IngestRepository> {
    const project = await this.projects.findOwned(actor.teamId, slug);
    const entry = this.registry.identityVerifiers().find((item) => item.id === input.provider);
    if (!entry) {
      const message = 'Escolha uma plataforma da lista.';
      throw new AppError('VALIDATION', message, { provider: message });
    }
    const parsed = entry.verifier.parseRepository(input.name);
    if (!parsed) throw new AppError('VALIDATION', NAME_EXAMPLE, { name: NAME_EXAMPLE });

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, actor.teamId, project.id);
        await assertStillAdmin(tx, actor);
        const count = await tx.ingestRepository.count({ where: { projectId: project.id } });
        if (count >= INGEST_REPOSITORIES_MAX) {
          throw new AppError(
            'CONFLICT',
            `Cada projeto pode autorizar no máximo ${INGEST_REPOSITORIES_MAX} repositórios.`,
          );
        }
        return tx.ingestRepository.create({
          data: {
            teamId: actor.teamId,
            projectId: project.id,
            provider: entry.id,
            name: parsed.name,
            nameKey: parsed.key,
            createdAt: this.clock.now(),
          },
          select: REPOSITORY_FIELDS,
        });
      });
      this.logger.log(`Repositório ${row.id} autorizado a avisar o projeto ${project.id}.`);
      return toRepository(row, this.registry);
    } catch (error) {
      // O índice único `(projeto, plataforma, nome em minúsculas)` decide.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('CONFLICT', ALREADY_THERE, { name: ALREADY_THERE });
      }
      throw error;
    }
  }

  async remove(actor: Actor, slug: string, id: string): Promise<void> {
    const project = await this.projects.findOwned(actor.teamId, slug);
    const notFound = () => new AppError('NOT_FOUND', 'Repositório não encontrado.');
    // Um id que não é UUID nem chega ao banco (o Prisma o trataria como erro interno).
    if (!z.guid().safeParse(id).success) throw notFound();

    await this.prisma.$transaction(async (tx) => {
      await lockProject(tx, actor.teamId, project.id);
      await assertStillAdmin(tx, actor);
      const { count } = await tx.ingestRepository.deleteMany({
        where: { id, projectId: project.id, teamId: actor.teamId },
      });
      if (count === 0) throw notFound();
    });
    this.logger.log(`Repositório ${id} deixou de poder avisar o projeto ${project.id}.`);
  }
}

// Os números da plataforma nunca saem: só se o repositório já foi confirmado pelo primeiro aviso.
export function toRepository(row: RepositoryRow, registry: ProviderRegistry): IngestRepository {
  return {
    id: row.id,
    provider: row.provider,
    providerLabel: registry.get(row.provider)?.meta.displayName ?? row.provider,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    confirmed: row.externalId !== null,
  };
}
