// Reservar e liberar um ambiente: o corpo das duas ações e as regras puras que a API e a tela
// compartilham (quando a reserva vence e quem pode liberar).
import { z } from 'zod';
import type { Role } from './auth';
import type { EnvironmentView } from './board';
import { type Duration, durationSchema } from './duration';
import { optionalTextSchema } from './text';
import { TICKET_LINK_NEEDS_KEY } from './ticket-search';

const HOUR_MS = 60 * 60 * 1000;

// Quanto cada prazo dura. `UNTIL_RELEASED` não tem fim.
const DURATION_MS: Record<Exclude<Duration, 'UNTIL_RELEASED'>, number> = {
  H4: 4 * HOUR_MS,
  D1: 24 * HOUR_MS,
  D3: 72 * HOUR_MS,
};

/** Quando uma reserva feita em `now` vence; `null` é "até liberar". */
export function expiresAtFor(duration: Duration, now: Date): Date | null {
  if (duration === 'UNTIL_RELEASED') return null;
  return new Date(now.getTime() + DURATION_MS[duration]);
}

// Corpo de `POST environments/:env/reservation`. O ticket informado passa a ser o do ambiente.
// `ticketLinked`: a pessoa escolheu o ticket na busca. A API então lê o título na plataforma e não
// confia no enviado.
export const reserveSchema = z
  .object({
    duration: durationSchema,
    ticketKey: optionalTextSchema('A chave do ticket', 40),
    ticketTitle: optionalTextSchema('O título do ticket', 200),
    ticketLinked: z.boolean().default(false),
    note: optionalTextSchema('A nota', 500),
  })
  .refine((input) => !input.ticketLinked || input.ticketKey !== null, {
    path: ['ticketKey'],
    message: TICKET_LINK_NEEDS_KEY,
  });

// Corpo de `POST environments/:env/release`. `expectedReservationId` é a reserva que a pessoa
// viu (`null` ao liberar um uso manual) e `version` é a do ambiente: se algo mudou, a API recusa.
export const releaseSchema = z.object({
  expectedReservationId: z.guid('Identificador de reserva inválido.').nullable(),
  version: z.number({ error: 'Informe a versão.' }).int().min(0),
  note: optionalTextSchema('A nota', 500),
});

export type ReserveInput = z.infer<typeof reserveSchema>;
export type ReleaseInput = z.infer<typeof releaseSchema>;

/**
 * Quem pode liberar o ambiente como ele está: a reserva, só quem reservou ou um admin; o uso
 * manual, qualquer membro. Livre e bloqueado não têm o que liberar.
 */
export function canRelease(
  environment: Pick<EnvironmentView, 'status' | 'reservation'>,
  member: { userId: string; role: Role },
): boolean {
  if (environment.status === 'uso') return true;
  if (environment.status !== 'reservado' || !environment.reservation) return false;
  return member.role === 'admin' || environment.reservation.by.userId === member.userId;
}
