// O histórico do projeto: a consulta (`GET /projects/:project/events`) e a página que a API devolve.
// O front valida a resposta com os mesmos schemas.
import { z } from 'zod';
import { type EventType, eventDataSchema, eventTypeSchema, originSchema } from './events';
import { envStatusSchema } from './status';
import { slugSchema } from './team';

export const HISTORY_PAGE_SIZE = 50;
export const HISTORY_PAGE_MAX = 100;

// Filtros da URL. `limit` e `from` chegam como texto na query string.
export const eventQuerySchema = z.object({
  environment: slugSchema.optional(),
  type: eventTypeSchema.optional(),
  // Só eventos desta hora em diante.
  from: z.iso.datetime().optional(),
  // Opaco: só a API o monta e o lê (`apps/api/src/history/cursor.ts`).
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(HISTORY_PAGE_MAX).default(HISTORY_PAGE_SIZE),
});

// `data` repete o tipo do evento, como `eventDataSchema`.
export const eventViewSchema = z.object({
  id: z.string(),
  type: eventTypeSchema,
  data: eventDataSchema,
  origin: originSchema,
  occurredAt: z.iso.datetime(),
  // `null` quando ninguém agiu (reserva vencida). Quem saiu da equipe continua com o nome.
  actor: z.object({ name: z.string() }).nullable(),
  environment: z.object({
    slug: z.string(),
    name: z.string(),
    // O de agora; `null` num ambiente arquivado, que não tem status.
    status: envStatusSchema.nullable(),
    archived: z.boolean(),
  }),
});

export const eventPageSchema = z.object({
  items: z.array(eventViewSchema),
  nextCursor: z.string().nullable(),
});

export type EventQuery = z.infer<typeof eventQuerySchema>;
export type EventView = z.infer<typeof eventViewSchema>;
export type EventPage = z.infer<typeof eventPageSchema>;

// Como cada tipo aparece no filtro do histórico.
export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  environment_created: 'Ambiente criado',
  environment_archived: 'Ambiente arquivado',
  edited: 'Edição',
  reserved: 'Reserva',
  released: 'Liberação',
  used: 'Uso',
  expired: 'Expiração',
  blocked: 'Bloqueio',
  unblocked: 'Desbloqueio',
  deploy_notice_dismissed: 'Aviso dispensado',
};
