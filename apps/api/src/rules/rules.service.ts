import type { RulesResponse, RulesUpdate } from '@env/shared';
import { Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error';
import type { Prisma } from '../generated/prisma/client';
import { ProviderRegistry } from '../adapters/registry';
import { PrismaService } from '../prisma/prisma.service';
import { projectNotFound } from '../projects/project-not-found';
import { ProjectsService } from '../projects/projects.service';

const VERSION_CONFLICT = 'Outra pessoa alterou as regras.';

const RESPONSE_FIELDS = {
  ticketRegex: true,
  defaultDuration: true,
  validateConsistency: true,
  rulesVersion: true,
} satisfies Prisma.ProjectSelect;

// As regras são três colunas do próprio projeto, mais a versão (`rulesVersion`).
@Injectable()
export class RulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly providers: ProviderRegistry,
  ) {}

  async get(teamId: string, slug: string): Promise<RulesResponse> {
    const project = await this.projects.findOwned(teamId, slug);
    const { ticketRegex, defaultDuration, validateConsistency, rulesVersion } = project;
    const suggestedTicketRegex = await this.suggest(teamId, project.trackerConnectionId);
    return {
      ticketRegex,
      defaultDuration,
      validateConsistency,
      version: rulesVersion,
      suggestedTicketRegex,
    };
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

  /**
   * Substitui as três regras, se `version` for a que a pessoa viu. Senão responde 409, mesmo que
   * ela não mude nada: o formulário dela está velho.
   */
  async update(teamId: string, slug: string, input: RulesUpdate): Promise<RulesResponse> {
    const { id, trackerConnectionId } = await this.projects.findOwned(teamId, slug);
    const { version, ...rules } = input;
    // A versão e os filtros vão na própria gravação, que é um comando só (por isso dispensa a
    // trava): de duas gravações com a mesma versão só uma altera a linha. Se alguém arquivou o
    // projeto depois da busca, o banco também não altera nada.
    const [updated] = await this.prisma.project.updateManyAndReturn({
      where: { id, teamId, archivedAt: null, rulesVersion: version },
      data: { ...rules, rulesVersion: { increment: 1 } },
      select: RESPONSE_FIELDS,
    });
    if (!updated) {
      // Nenhuma linha: o projeto sumiu ou a versão não é mais a do banco.
      const still = await this.prisma.project.findFirst({
        where: { id, teamId, archivedAt: null },
        select: { id: true },
      });
      if (!still) throw projectNotFound();
      throw new AppError('VERSION_CONFLICT', VERSION_CONFLICT);
    }
    const { rulesVersion, ...saved } = updated;
    return {
      ...saved,
      version: rulesVersion,
      suggestedTicketRegex: await this.suggest(teamId, trackerConnectionId),
    };
  }
}
