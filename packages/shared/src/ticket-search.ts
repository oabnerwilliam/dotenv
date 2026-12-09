// Busca de ticket no gerenciador de tarefas do projeto (fase 2, história 11): a consulta que a
// tela manda e a resposta da API.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';

export const TICKET_SEARCH_MAX = 20;
const QUERY_MIN = 2;
const QUERY_MAX = 100;

// Consulta de `GET /projects/:project/tickets?q=`.
export const ticketSearchQuerySchema = z.object({
  q: z
    .string({ error: 'Informe o que buscar.' })
    .trim()
    .min(QUERY_MIN, `Digite pelo menos ${QUERY_MIN} caracteres.`)
    .max(QUERY_MAX, `A busca pode ter no máximo ${QUERY_MAX} caracteres.`)
    .regex(TEXT_PATTERN, 'A busca tem caracteres que não são permitidos.'),
});

// Um ticket como a busca o devolve. `status` é o nome exato que a plataforma usa. Sem o endereço
// do ticket: a tela não o usa, e um endereço vindo da plataforma precisaria ser validado.
export const trackerTicketSchema = z.object({
  key: z.string(),
  title: z.string(),
  status: z.string(),
});

// `available` falso: o projeto não tem conexão de tarefas, ou a plataforma ainda não tem busca. A
// tela mostra então o campo de texto simples.
export const ticketSearchSchema = z.object({
  available: z.boolean(),
  tickets: z.array(trackerTicketSchema).max(TICKET_SEARCH_MAX),
});

export type TicketSearchQuery = z.infer<typeof ticketSearchQuerySchema>;
export type TrackerTicket = z.infer<typeof trackerTicketSchema>;
export type TicketSearch = z.infer<typeof ticketSearchSchema>;

export const TICKET_LINK_NEEDS_KEY = 'Escolha um ticket da busca.';
