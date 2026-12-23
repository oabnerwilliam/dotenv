import { TICKET_SEARCH_MAX, type TicketSearch, type TrackerTicket } from '@env/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { ProviderError, type TicketInfo } from '../adapters/types';
import { AppError } from '../common/app-error';
import { withTimeout } from '../common/with-timeout';
import { ConnectionsService } from '../connections/connections.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { platformText } from './ticket-text';

// A busca acompanha a digitação: se a plataforma demora, a tela mostra a falha e a pessoa digita.
const SEARCH_TIMEOUT_MS = 8_000;
// Ler o ticket escolhido acontece ao salvar: a pessoa espera por isso.
const READ_TIMEOUT_MS = 5_000;

// Os tamanhos dos campos do ambiente (os mesmos do formulário de edição).
export const TICKET_KEY_MAX = 40;
export const TICKET_TITLE_MAX = 200;
export const TICKET_STATUS_MAX = 40;
// O Dev tem o mesmo limite da edição (`devName` em `@env/shared`).
const DEV_MAX = 80;

/** O responsável do ticket como o campo Dev o guarda; `null` sem responsável. */
export function assigneeName(assignee: string | null | undefined): string | null {
  return assignee ? platformText(assignee, DEV_MAX) || null : null;
}

const FAILURE_MESSAGE: Record<ProviderError['reason'], string> = {
  ok: 'Não foi possível buscar os tickets.',
  invalid_credential: 'A plataforma recusou o token. Peça a um admin para editar a conexão.',
  no_access: 'O token não tem acesso aos tickets deste projeto.',
  rate_limited: 'A plataforma atingiu o limite de requisições. Tente de novo em alguns minutos.',
  unavailable: 'Não foi possível falar com a plataforma de tarefas. Tente de novo.',
};

/** Resultado de ler um ticket ao salvar. */
export type TicketLookup =
  | { found: TrackerTicket; assignee: string | null }
  // A plataforma respondeu: este ticket não existe ou o token não o enxerga.
  | { found: null }
  // Não deu para perguntar: o projeto não tem conexão de tarefas com leitura (`no_tracker`) ou a
  // plataforma falhou (`failed`).
  | { unavailable: 'no_tracker' | 'failed' };

// Busca e lê tickets na conexão de tarefas do projeto. Só lê. O log traz só ids e o tipo do erro:
// a mensagem de uma plataforma poderia citar o token.
@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ConnectionsService,
    private readonly providers: ProviderRegistry,
    private readonly projects: ProjectsService,
  ) {}

  /** A busca da tela: tickets que combinam com o texto, já limpos. */
  async search(teamId: string, slug: string, query: string): Promise<TicketSearch> {
    const project = await this.projects.findOwned(teamId, slug);
    const connectionId = await this.readableConnection(teamId, project.trackerConnectionId);
    if (!connectionId) return { available: false, tickets: [] };

    const { adapter, connection } = await this.connections.openTrackerProvider(
      teamId,
      connectionId,
    );
    let found: TicketInfo[];
    try {
      found = await withTimeout(adapter.searchTickets(connection, query), SEARCH_TIMEOUT_MS);
    } catch (error) {
      this.logger.warn(
        `Falha ao buscar tickets da conexão ${connectionId}: ${describe(error)}`,
      );
      const reason = error instanceof ProviderError ? error.reason : 'unavailable';
      throw new AppError('CONFLICT', FAILURE_MESSAGE[reason]);
    }
    const tickets = found
      .map(toTrackerTicket)
      .filter((ticket): ticket is TrackerTicket => ticket !== null)
      .slice(0, TICKET_SEARCH_MAX);
    return { available: true, tickets };
  }

  /**
   * Lê um ticket pela chave, para gravar o que a plataforma diz (e não o que a tela mandou).
   * Nunca lança por causa da plataforma: a integração não impede reservar nem editar.
   */
  async lookup(
    teamId: string,
    trackerConnectionId: string | null,
    key: string,
  ): Promise<TicketLookup> {
    const connectionId = await this.readableConnection(teamId, trackerConnectionId);
    if (!connectionId) return { unavailable: 'no_tracker' };
    try {
      const { adapter, connection } = await this.connections.openTrackerProvider(
        teamId,
        connectionId,
      );
      const ticket = await withTimeout(adapter.getTicket(connection, key), READ_TIMEOUT_MS);
      const found = ticket ? toTrackerTicket(ticket) : null;
      return found ? { found, assignee: assigneeName(ticket?.assignee) } : { found: null };
    } catch (error) {
      this.logger.warn(`Falha ao ler um ticket da conexão ${connectionId}: ${describe(error)}`);
      return { unavailable: 'failed' };
    }
  }

  /** A conexão de tarefas do projeto existe e a plataforma dela lê tickets? */
  async followsTracker(teamId: string, trackerConnectionId: string | null): Promise<boolean> {
    return (await this.readableConnection(teamId, trackerConnectionId)) !== null;
  }

  // A conexão de tarefas do projeto, se a plataforma dela busca e lê tickets.
  private async readableConnection(
    teamId: string,
    trackerConnectionId: string | null,
  ): Promise<string | null> {
    if (!trackerConnectionId) return null;
    const connection = await this.prisma.connection.findFirst({
      where: {
        id: trackerConnectionId,
        teamId,
        kind: 'tracker',
        provider: { in: this.providers.readableTrackerProviderIds() },
      },
      select: { id: true },
    });
    return connection?.id ?? null;
  }
}

// O ticket como a tela e o ambiente o guardam. `null` se a chave não cabe no campo ou se não
// sobra texto visível na chave ou no status (o título pode ficar vazio).
export function toTrackerTicket(ticket: TicketInfo): TrackerTicket | null {
  const key = platformText(ticket.key, TICKET_KEY_MAX + 1);
  const status = platformText(ticket.status, TICKET_STATUS_MAX);
  if (!key || key.length > TICKET_KEY_MAX || !status) return null;
  return {
    key,
    title: platformText(ticket.title, TICKET_TITLE_MAX),
    status,
  };
}

// Para o log: o motivo de uma recusa da plataforma (sem token nem dado) ou só o tipo do erro.
function describe(error: unknown): string {
  if (error instanceof ProviderError) return error.message;
  return error instanceof Error ? `${error.name}.` : 'erro desconhecido.';
}
