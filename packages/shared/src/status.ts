import { z } from 'zod';

export const envStatusSchema = z.enum(['livre', 'reservado', 'uso', 'bloqueado']);

export type EnvStatus = z.infer<typeof envStatusSchema>;

export const STATUS_LABEL: Record<EnvStatus, string> = {
  livre: 'Livre',
  reservado: 'Reservado',
  uso: 'Em uso',
  bloqueado: 'Bloqueado',
};

// O status exibido (spec, seção 7): bloqueio aberto, senão reserva ativa, senão o campo de uso.
// A hora vem de fora, para a regra não depender do relógio da máquina.
export function calcularStatus(
  e: {
    uso: 'livre' | 'uso';
    reservaAberta?: { expiraEm: Date | null };
    bloqueioAberto: boolean;
  },
  agora: Date,
): EnvStatus {
  if (e.bloqueioAberto) return 'bloqueado';

  // `expiraEm` vazio é "até liberar". No instante do vencimento a reserva já não vale.
  const reserva = e.reservaAberta;
  if (reserva && (reserva.expiraEm === null || reserva.expiraEm > agora)) return 'reservado';

  return e.uso;
}
