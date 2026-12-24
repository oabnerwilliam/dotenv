import { z } from 'zod';
import { blockReasonSchema } from './block';

// De onde veio um dado ou um evento. Na fase 1 é sempre `manual`; as outras dizem o tipo da fonte (código, tarefas, pipeline).
export const originSchema = z.enum(['manual', 'code', 'tracker', 'pipeline']);

// Todos os tipos do histórico.
export const eventTypeSchema = z.enum([
  'environment_created',
  'environment_archived',
  'edited',
  'reserved',
  'released',
  'used',
  'expired',
  'blocked',
  'unblocked',
  'deploy_notice_dismissed',
]);

// Uma mudança feita na edição de um ambiente. `service` (o nome) só vem em `branch` e
// `deployedAt`. `usage` vai como `free`/`in_use` e as datas em ISO UTC. Mora aqui, e não em
// `environment-edit.ts`, porque `board.ts` já importa este arquivo.
export const changeSchema = z.object({
  field: z.enum([
    'usage',
    'ticketKey',
    'ticketTitle',
    'ticketStatus',
    'dev',
    'qa',
    'branch',
    'deployedAt',
  ]),
  service: z.string().optional(),
  from: z.string().nullable(),
  to: z.string().nullable(),
});

// O tipo de um evento junto com os dados dele: cada tipo tem o seu formato. Aqui só entram os
// que já são gravados; as próximas histórias acrescentam os delas.
export const eventDataSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('environment_created') }),
  z.object({ type: z.literal('environment_archived') }),
  z.object({ type: z.literal('edited'), changes: z.array(changeSchema) }),
  z.object({
    type: z.literal('reserved'),
    expiresAt: z.iso.datetime().nullable(),
    ticketKey: z.string().nullable(),
    note: z.string().nullable(),
  }),
  // `kind`: o que foi liberado, a reserva ou o uso manual.
  z.object({
    type: z.literal('released'),
    kind: z.enum(['reservation', 'usage']),
    note: z.string().nullable(),
  }),
  // `kind`: o ambiente estava livre ou reservado (e a reserva acabou com o uso). `ticketKey`: o
  // ticket que as branches preencheram nessa hora.
  z.object({
    type: z.literal('used'),
    kind: z.enum(['free', 'reservation']),
    ticketKey: z.string().optional(),
  }),
  // Quem tinha reservado, já que a expiração não tem autor. `outcome`: como o ambiente ficou (com
  // um deploy sem resposta, em uso). Os eventos antigos não o têm.
  z.object({
    type: z.literal('expired'),
    reservedById: z.string(),
    reservedByName: z.string(),
    outcome: z.enum(['free', 'in_use']).optional(),
    ticketKey: z.string().optional(),
  }),
  // O motivo é o da lista; a descrição é o texto que a pessoa escreveu.
  z.object({ type: z.literal('blocked'), reason: blockReasonSchema, description: z.string() }),
  z.object({ type: z.literal('unblocked') }),
  // "Foi engano": o aviso de deploy em ambiente reservado foi dispensado.
  z.object({ type: z.literal('deploy_notice_dismissed') }),
]);

export type Change = z.infer<typeof changeSchema>;
export type Origin = z.infer<typeof originSchema>;
export type EventType = z.infer<typeof eventTypeSchema>;
export type EventData = z.infer<typeof eventDataSchema>;
