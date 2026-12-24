import type {
  ProjectConnectionRef,
  ProjectConnections,
  ProjectConnectionsInput,
} from '@env/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { assertStillAdmin } from '../auth/assert-still-admin';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { lockProject } from '../common/lock-project';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from './projects.service';

const REF_FIELDS = { id: true, name: true, provider: true } satisfies Prisma.ConnectionSelect;

const NOT_FOUND = 'Conexão não encontrada.';

// Quais conexões da equipe o projeto usa: no máximo uma de código e uma de tarefas. Toda consulta
// filtra pela equipe de quem chama, então uma conexão de outra equipe é "não encontrada".
@Injectable()
export class ProjectConnectionsService {
  private readonly logger = new Logger(ProjectConnectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly providers: ProviderRegistry,
  ) {}

  async get(teamId: string, slug: string): Promise<ProjectConnections> {
    const project = await this.projects.findOwned(teamId, slug);
    return this.load(this.prisma, teamId, project);
  }

  /** Substitui as duas escolhas de uma vez; `null` tira a conexão. */
  async set(
    actor: Actor,
    slug: string,
    input: ProjectConnectionsInput,
  ): Promise<ProjectConnections> {
    const { id: projectId } = await this.projects.findOwned(actor.teamId, slug);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, actor.teamId, projectId);
        await assertStillAdmin(tx, actor);
        await this.assertChoice(tx, actor.teamId, input.codeConnectionId, 'code');
        await this.assertChoice(tx, actor.teamId, input.trackerConnectionId, 'tracker');
        const before = await tx.project.findUniqueOrThrow({
          where: { id: projectId },
          select: { trackerConnectionId: true },
        });
        const project = await tx.project.update({
          where: { id: projectId },
          data: {
            codeConnectionId: input.codeConnectionId,
            trackerConnectionId: input.trackerConnectionId,
            // Outra conexão de tarefas: a última consulta (e a falha dela) era da antiga. Zerar faz a
            // aba Tarefas voltar a "aguardando" e a consulta rodar já, sem o espaçamento de 30 s.
            ...(before.trackerConnectionId !== input.trackerConnectionId && {
              ticketsTriedAt: null,
              ticketsError: null,
              ticketsReleaseFailed: false,
            }),
          },
          select: { codeConnectionId: true, trackerConnectionId: true },
        });
        return this.load(tx, actor.teamId, project);
      });
      this.logger.log(`Conexões do projeto ${projectId} escolhidas na equipe ${actor.teamId}.`);
      return result;
    } catch (error) {
      // A conexão foi removida entre a conferência e a gravação: a chave estrangeira recusa.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new AppError('NOT_FOUND', NOT_FOUND);
      }
      throw error;
    }
  }

  private async assertChoice(
    tx: Prisma.TransactionClient,
    teamId: string,
    id: string | null,
    kind: 'code' | 'tracker',
  ): Promise<void> {
    if (!id) return;
    const found = await tx.connection.findFirst({
      where: { id, teamId },
      select: { kind: true },
    });
    if (!found) throw new AppError('NOT_FOUND', NOT_FOUND);
    if (found.kind !== kind) {
      const field = kind === 'code' ? 'codeConnectionId' : 'trackerConnectionId';
      const message =
        kind === 'code' ? 'Escolha uma conexão de código.' : 'Escolha uma conexão de tarefas.';
      throw new AppError('VALIDATION', message, { [field]: message });
    }
  }

  private async load(
    db: Prisma.TransactionClient | PrismaService,
    teamId: string,
    ids: { codeConnectionId: string | null; trackerConnectionId: string | null },
  ): Promise<ProjectConnections> {
    return {
      code: await this.ref(db, teamId, ids.codeConnectionId),
      tracker: await this.ref(db, teamId, ids.trackerConnectionId),
    };
  }

  private async ref(
    db: Prisma.TransactionClient | PrismaService,
    teamId: string,
    id: string | null,
  ): Promise<ProjectConnectionRef | null> {
    if (!id) return null;
    const row = await db.connection.findFirst({ where: { id, teamId }, select: REF_FIELDS });
    if (!row) return null;
    return {
      ...row,
      providerName: this.providers.get(row.provider)?.meta.displayName ?? row.provider,
    };
  }
}
