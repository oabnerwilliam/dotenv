import { z } from 'zod';

// De onde veio um dado ou um evento. Na fase 1 é sempre `manual`.
export const originSchema = z.enum(['manual', 'github', 'jira']);

// Todos os tipos do histórico.
export const eventTypeSchema = z.enum([
  'environment_created',
  'environment_archived',
  'edited',
  'reserved',
  'released',
  'expired',
  'blocked',
  'unblocked',
]);

// O tipo de um evento junto com os dados dele: cada tipo tem o seu formato. Aqui só entram os
// que já são gravados; as próximas histórias acrescentam os delas.
export const eventDataSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('environment_created') }),
  z.object({ type: z.literal('environment_archived') }),
]);

export type Origin = z.infer<typeof originSchema>;
export type EventType = z.infer<typeof eventTypeSchema>;
export type EventData = z.infer<typeof eventDataSchema>;
