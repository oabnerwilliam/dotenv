// O board: o estado de todos os ambientes de um projeto, como a API o devolve. O front valida a
// resposta com os mesmos schemas. Campos que não estão aqui são descartados.
import { z } from 'zod';
import { blockReasonSchema } from './block';
import { originSchema } from './events';
import { envTypeSchema } from './settings';
import { envStatusSchema } from './status';
import { ticketNoticeSchema } from './ticket-from-deploy';

// Data e hora em ISO 8601 UTC, como `2026-11-29T12:00:00.000Z`.
const dateTimeSchema = z.iso.datetime();

// Dev ou QA. É texto livre: a pessoa pode ainda não ter conta.
export const personSchema = z.object({ name: z.string(), origin: originSchema });

// Quem fez uma reserva ou um bloqueio: sempre alguém com conta.
export const actorSchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
});

const ticketSchema = z.object({
  key: z.string().nullable(),
  title: z.string().nullable(),
  status: z.string().nullable(),
  origin: originSchema,
});

// O último deploy observado no serviço (aviso do pipeline ou leitura da plataforma), guardado à
// parte do valor visível.
const detectedSchema = z.object({
  branch: z.string(),
  deployedAt: dateTimeSchema,
  origin: z.enum(['pipeline', 'code']),
});

// O que está num serviço do ambiente. Sem branch registrada, `branch` vem `null`.
const environmentServiceSchema = z.object({
  serviceId: z.string(),
  name: z.string(),
  baseBranch: z.string(),
  order: z.number().int(),
  branch: z.string().nullable(),
  deployedAt: dateTimeSchema.nullable(),
  origin: originSchema,
  detected: detectedSchema.nullable(),
});

// Resultado de `analisarBranches`.
const consistencySchema = z.object({
  total: z.number().int(),
  alinhados: z.number().int(),
  divergentes: z.array(z.string()),
});

const reservationSchema = z.object({
  id: z.string(),
  by: actorSchema,
  // Vazio é "até liberar".
  expiresAt: dateTimeSchema.nullable(),
  note: z.string().nullable(),
  createdAt: dateTimeSchema,
});

const blockViewSchema = z.object({
  id: z.string(),
  by: actorSchema,
  reason: blockReasonSchema,
  description: z.string(),
  forecast: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});

// Um ambiente com tudo o que o card e o modal mostram.
export const environmentViewSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  type: envTypeSchema,
  pipelineEnvironment: z.string().nullable(),
  // Cresce a cada edição dos dados do ambiente.
  version: z.number().int(),
  // O status exibido, já calculado. `usage` é o campo que fica por baixo da reserva e do bloqueio.
  status: envStatusSchema,
  statusSince: dateTimeSchema,
  usage: z.enum(['free', 'in_use']),
  ticket: ticketSchema.nullable(),
  dev: personSchema.nullable(),
  // O responsável do ticket no gerenciador (fase 2, história 20), à parte do Dev visível; `null`
  // sem ticket ligado ou sem responsável.
  devDetected: z.string().nullable(),
  qa: personSchema.nullable(),
  // Todos os serviços do projeto, na ordem deles.
  services: z.array(environmentServiceSchema),
  // Serviço cuja branch representa o ambiente; `null` sem nenhuma branch.
  mainServiceId: z.string().nullable(),
  lastDeployAt: dateTimeSchema.nullable(),
  // `null` com a validação desligada no projeto ou sem nenhuma branch.
  consistency: consistencySchema.nullable(),
  // O ticket das branches não combina com o do ambiente (fase 2, história 19). Calculado a cada
  // leitura, como a consistência; vale mesmo com a validação desligada.
  ticketNotice: ticketNoticeSchema.nullable(),
  reservation: reservationSchema.nullable(),
  // O deploy feito neste ambiente reservado que ninguém respondeu (fase 2, história 25): a hora
  // dele, ou `null`. Calculado a cada leitura, e só com o status exibido reservado.
  reservedDeployAt: dateTimeSchema.nullable(),
  block: blockViewSchema.nullable(),
});

// Resposta de `GET /projects/:project/board`.
export const boardSchema = z.object({
  environments: z.array(environmentViewSchema),
  generatedAt: dateTimeSchema,
});

export type Person = z.infer<typeof personSchema>;
export type Actor = z.infer<typeof actorSchema>;
export type EnvironmentTicket = z.infer<typeof ticketSchema>;
export type EnvironmentServiceView = z.infer<typeof environmentServiceSchema>;
export type Reservation = z.infer<typeof reservationSchema>;
export type Block = z.infer<typeof blockViewSchema>;
export type EnvironmentView = z.infer<typeof environmentViewSchema>;
export type Board = z.infer<typeof boardSchema>;
