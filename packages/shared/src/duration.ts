import { z } from 'zod';

// Prazo de uma reserva. Os valores são os do enum `DefaultDuration` do banco.
export const durationSchema = z.enum(['H4', 'D1', 'D3', 'UNTIL_RELEASED'], {
  error: 'Escolha o prazo.',
});

export type Duration = z.infer<typeof durationSchema>;

export const DURATION_LABEL: Record<Duration, string> = {
  H4: '4 horas',
  D1: '24 horas',
  D3: '3 dias',
  UNTIL_RELEASED: 'Até liberar',
};
