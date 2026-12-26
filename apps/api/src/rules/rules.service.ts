import {
  type RulesResponse,
  type RulesStatuses,
  type RulesUpdate,
  statusNaoEncontrados,
} from '@env/shared';
import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '../common/app-error';
import type { Prisma } from '../generated/prisma/client';
import { ProviderRegistry } from '../adapters/registry';
import { withTimeout } from '../common/with-timeout';
import { ConnectionsService } from '../connections/connections.service';
import { PrismaService } from '../prisma/prisma.service';
import { projectNotFound } from '../projects/project-not-found';
import { ProjectsService } from '../projects/projects.service';

const VERSION_CONFLICT = 'Outra pessoa alterou as regras.';

const RESPONSE_FIELDS = {
  ticketRegex: true,
  defaultDuration: true,
  validateConsistency: true,
  releaseOnStatus: true,
  releaseStatuses: true,
  releaseOnMerge: true,
  trackerProjectKey: true,
  autoMarkInUse: true,
  autoFillTicket: true,
  autoFollowAssignee: true,
  rulesVersion: true,
} satisfies Prisma.ProjectSelect;

// Prazo para a plataforma de tarefas listar os status (a tela espera por ele).
const STATUSES_TIMEOUT_MS = 10_000;

type Saved = Prisma.ProjectGetPayload<{ select: typeof RESPONSE_FIELDS }>;

// A chave do projeto sem valor é `''` na tela e nula no banco.
function toResponse(saved: Saved, suggestedTicketRegex: string | null): RulesResponse {
  const { rulesVersion, trackerProjectKey, ...rules } = saved;
  return {
    ...rules,
    trackerProjectKey: trackerProjectKey ?? '',
    version: rulesVersion,
    suggestedTicketRegex,
  };
}

// As regras são colunas do próprio projeto, mais a versão (`rulesVersion`).
@Injectable()
export class RulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly providers: ProviderRegistry,
    private readonly connections: ConnectionsService,
  ) {}

  private readonly logger = new Logger(RulesService.name);

  async get(teamId: string, slug: string): Promise<RulesResponse> {
    const project = await this.projects.findOwned(teamId, slug);
    const { trackerConnectionId } = project;
    return toResponse(
      {
        ticketRegex: project.ticketRegex,
        defaultDuration: project.defaultDuration,
        validateConsistency: project.validateConsistency,
        releaseOnStatus: project.releaseOnStatus,
        releaseStatuses: project.releaseStatuses,
        releaseOnMerge: project.releaseOnMerge,
        trackerProjectKey: project.trackerProjectKey,
        autoMarkInUse: project.autoMarkInUse,
        autoFillTicket: project.autoFillTicket,
        autoFollowAssignee: project.autoFollowAssignee,
        rulesVersion: project.rulesVersion,
      },
      await this.suggest(teamId, trackerConnectionId),
    );
  }

  /**
   * Os status da plataforma de tarefas, para os chips: os nomes exatos, na ordem dela. Diz por que
   * a lista falta (sem conexão, sem chave do projeto, plataforma fora do ar) e quais dos status já
   * escolhidos ela não tem mais.
   */
  async statuses(teamId: string, slug: string): Promise<RulesStatuses> {
    const project = await this.projects.findOwned(teamId, slug);
    const { trackerConnectionId, trackerProjectKey, releaseStatuses } = project;
    const none = (state: RulesStatuses['state']): RulesStatuses => ({
      state,
      statuses: [],
      notFound: [],
    });
    if (!trackerConnectionId) return none('no_tracker');
    if (!trackerProjectKey) return none('no_key');
    try {
      const { adapter, connection } = await this.connections.openTrackerProvider(
        teamId,
        trackerConnectionId,
      );
      const statuses = await withTimeout(
        adapter.listStatuses(connection, trackerProjectKey),
        STATUSES_TIMEOUT_MS,
      );
      return { state: 'ok', statuses, notFound: statusNaoEncontrados(releaseStatuses, statuses) };
    } catch (error) {
      // O log traz só o tipo do erro: a mensagem de uma plataforma poderia citar o token.
      this.logger.warn(
        `Falha ao listar os status do projeto ${project.id}: ${(error as Error).name}.`,
      );
      return none('unavailable');
    }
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
   * Substitui as regras, se `version` for a que a pessoa viu. Senão responde 409, mesmo que
   * ela não mude nada: o formulário dela está velho.
   */
  async update(teamId: string, slug: string, input: RulesUpdate): Promise<RulesResponse> {
    const { id, trackerConnectionId } = await this.projects.findOwned(teamId, slug);
    const { version, trackerProjectKey, releaseStatuses, ...rest } = input;
    const rules = {
      ...rest,
      // Sem repetição, na ordem em que a pessoa escolheu.
      releaseStatuses: [...new Set(releaseStatuses)],
      trackerProjectKey: trackerProjectKey === '' ? null : trackerProjectKey,
    };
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
    return toResponse(updated, await this.suggest(teamId, trackerConnectionId));
  }
}
