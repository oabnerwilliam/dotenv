import {
  calcularStatus,
  type EventPage,
  type EventQuery,
  type EventView,
  eventDataSchema,
} from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { ExpirationService } from '../environments/expiration.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { decodeCursor, encodeCursor } from './cursor';

// Só o que o status de hoje precisa: o uso e a reserva e o bloqueio abertos.
const EVENT_INCLUDE = {
  actor: { select: { name: true } },
  environment: {
    select: {
      slug: true,
      name: true,
      usage: true,
      archivedAt: true,
      reservations: { where: { endedAt: null }, select: { expiresAt: true }, take: 1 },
      blocks: { where: { endedAt: null }, select: { id: true }, take: 1 },
    },
  },
} satisfies Prisma.EventInclude;

type EventRow = Prisma.EventGetPayload<{ include: typeof EVENT_INCLUDE }>;

// O `teamId` de quem chama resolve o projeto (`findOwned`) e as consultas filtram pelo
// `projectId` obtido: é a barreira entre equipes e entre projetos.
@Injectable()
export class HistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly expiration: ExpirationService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Os eventos do projeto, do mais recente para o mais antigo, uma página por vez. */
  async list(teamId: string, projectSlug: string, query: EventQuery): Promise<EventPage> {
    const project = await this.projects.findOwned(teamId, projectSlug);
    const projectId = project.id;
    // Reservas vencidas são encerradas antes de ler (spec §7): o evento delas entra na lista.
    await this.expiration.expireDue({ projectId });

    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      throw new AppError('VALIDATION', 'Dados inválidos.', { cursor: 'Cursor inválido.' });
    }

    const environmentId = query.environment
      ? await this.environmentIdBySlug(projectId, query.environment)
      : undefined;
    // Um filtro de ambiente sem ambiente correspondente não acha nada.
    if (query.environment && !environmentId) return { items: [], nextCursor: null };

    const and: Prisma.EventWhereInput[] = [];
    if (cursor) {
      // Logo depois do último da página anterior, na ordem `occurredAt desc, id desc`.
      and.push({
        OR: [
          { occurredAt: { lt: cursor.occurredAt } },
          { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
        ],
      });
    }
    if (query.from) and.push({ occurredAt: { gte: new Date(query.from) } });

    const rows = await this.prisma.event.findMany({
      where: {
        projectId,
        ...(environmentId ? { environmentId } : {}),
        ...(query.type ? { type: query.type } : {}),
        AND: and,
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      // Um a mais, só para saber se há próxima página.
      take: query.limit + 1,
      include: EVENT_INCLUDE,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const now = this.clock.now();
    return {
      items: page.map((row) => toEventView(row, now)),
      nextCursor: rows.length > query.limit && last ? encodeCursor(last) : null,
    };
  }

  /** O ambiente ativo com o slug; sem ativo, o arquivado mais recentemente. */
  private async environmentIdBySlug(projectId: string, slug: string): Promise<string | undefined> {
    const environment = await this.prisma.environment.findFirst({
      where: { projectId, slug },
      // `archivedAt` nulo (ativo) vem primeiro; depois, o arquivado mais recente.
      orderBy: [{ archivedAt: { sort: 'desc', nulls: 'first' } }, { id: 'asc' }],
      select: { id: true },
    });
    return environment?.id;
  }
}

function toEventView(row: EventRow, now: Date): EventView {
  const { environment } = row;
  const archived = environment.archivedAt !== null;
  const open = environment.reservations[0];
  return {
    id: row.id,
    type: row.type,
    // O tipo tem coluna própria; o resto está no JSON (ver `EventsService.record`).
    data: eventDataSchema.parse({ type: row.type, ...(row.data as object) }),
    origin: row.origin,
    occurredAt: row.occurredAt.toISOString(),
    actor: row.actor ? { name: row.actor.name } : null,
    environment: {
      slug: environment.slug,
      name: environment.name,
      status: archived
        ? null
        : calcularStatus(
            {
              uso: environment.usage === 'free' ? 'livre' : 'uso',
              reservaAberta: open ? { expiraEm: open.expiresAt } : undefined,
              bloqueioAberto: environment.blocks.length > 0,
            },
            now,
          ),
      archived,
    },
  };
}
