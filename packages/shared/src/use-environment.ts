// "Usar" um ambiente: o corpo da ação e as regras puras que a API e a tela compartilham (quem
// pode usar e quando o Dev é obrigatório).
import { z } from 'zod';
import type { Role } from './auth';
import type { EnvironmentView } from './board';

// Corpo de `POST environments/:env/use`. `expectedReservationId` é a reserva que a pessoa viu
// (`null` ao usar um ambiente livre) e `version` é a do ambiente: se algo mudou, a API recusa.
export const useSchema = z.object({
  expectedReservationId: z.guid('Identificador de reserva inválido.').nullable(),
  version: z.number({ error: 'Informe a versão.' }).int().min(0),
});

export type UseInput = z.infer<typeof useSchema>;

export const USE_NEEDS_DEV = 'Informe o Dev antes de marcar o ambiente em uso.';
export const USE_FORBIDDEN = 'Só quem reservou ou um admin pode usar este ambiente reservado.';

/**
 * Quem pode marcar o ambiente como "em uso" pelo botão "Usar": livre, qualquer membro; reservado,
 * só quem reservou ou um admin. Em uso e bloqueado não têm o que usar.
 */
export function canUse(
  environment: Pick<EnvironmentView, 'status' | 'reservation'>,
  member: { userId: string; role: Role },
): boolean {
  if (environment.status === 'livre') return true;
  if (environment.status !== 'reservado' || !environment.reservation) return false;
  return member.role === 'admin' || environment.reservation.by.userId === member.userId;
}

/**
 * Falta o Dev? A regra vale só na passagem de livre para "em uso": quem já estava em uso sem Dev
 * (marcado por um deploy, por exemplo) continua podendo ser editado.
 */
export function needsDevToUse(
  before: 'free' | 'in_use',
  after: 'free' | 'in_use',
  devName: string | null | undefined,
): boolean {
  return before === 'free' && after === 'in_use' && !devName?.trim();
}
