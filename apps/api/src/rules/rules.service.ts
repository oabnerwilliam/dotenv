import type { Rules, RulesResponse } from '@env/shared';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { ProviderRegistry } from '../adapters/registry';
import { PrismaService } from '../prisma/prisma.service';
import { projectNotFound } from '../projects/project-not-found';
import { ProjectsService } from '../projects/projects.service';

const RESPONSE_FIELDS = {
  ticketRegex: true,
  defaultDuration: true,
  validateConsistency: true,
} satisfies Prisma.ProjectSelect;

// As regras são três colunas do próprio projeto.
@Injectable()
export class RulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly providers: ProviderRegistry,
  ) {}

  async get(teamId: string, slug: string): Promise<RulesResponse> {
    const project = await this.projects.findOwned(teamId, slug);
    const { ticketRegex, defaultDuration, validateConsistency } = project;
    const suggestedTicketRegex = await this.suggest(teamId, project.trackerConnectionId);
    return { ticketRegex, defaultDuration, validateConsistency, suggestedTicketRegex };
  }

  // O padrão da plataforma de tarefas da conexão escolhida, ou nulo sem conexão.
  private async suggest(teamId: string, connectionId: string | null): Promise<string | null> {
    if (!connectionId) return null;
    const connection = await this.prisma.connection.findFirst({
      where: { id: connectionId, teamId },
      select: { provider: true },
    });
    return connection
      ? (this.providers.get(connection.provider)?.meta.defaultTicketRegex ?? null)
      : null;
  }

  /** Substitui as três regras. Entre duas gravações ao mesmo tempo, vale a última. */
  async update(teamId: string, slug: string, rules: Rules): Promise<RulesResponse> {
    const { id, trackerConnectionId } = await this.projects.findOwned(teamId, slug);
    // Os filtros se repetem na própria gravação: se alguém arquivou o projeto depois da busca,
    // o banco não altera linha nenhuma. É um comando só, por isso dispensa a trava.
    const [updated] = await this.prisma.project.updateManyAndReturn({
      where: { id, teamId, archivedAt: null },
      data: rules,
      select: RESPONSE_FIELDS,
    });
    if (!updated) throw projectNotFound();
    return { ...updated, suggestedTicketRegex: await this.suggest(teamId, trackerConnectionId) };
  }
}
