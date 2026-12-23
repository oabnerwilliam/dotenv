// O deploy em ambiente reservado (fase 2, história 25). O deploy não muda o status de quem está
// reservado: ele acende um aviso, que a pessoa responde ("Está em uso" ou "Foi engano"), e faz a
// reserva que vence sem resposta terminar em "em uso". Regra pura: o aviso é calculado a cada
// leitura a partir do último deploy detectado em cada serviço, e só a dispensa é gravada.
import { z } from 'zod';
import type { DeploySource } from './deploy-apply';

export interface ServiceWithDetected {
  baseBranch: string;
  detected: { branch: string; deployedAt: string; origin: DeploySource } | null;
}

/**
 * O deploy mais novo, fora da base do serviço, dentro da janela (limites excluídos); senão,
 * `null`. A janela começa no início da reserva, ou no deploy que a pessoa dispensou.
 */
export function deployDuringReservation(
  services: readonly ServiceWithDetected[],
  window: { reservedAt: Date; dismissedAt: Date | null; expiresAt: Date | null },
): { deployedAt: string; origin: DeploySource } | null {
  const after = Math.max(window.reservedAt.getTime(), window.dismissedAt?.getTime() ?? 0);
  const before = window.expiresAt?.getTime() ?? Infinity;

  let newest: { deployedAt: string; origin: DeploySource } | null = null;
  for (const { baseBranch, detected } of services) {
    if (!detected || detected.branch === baseBranch) continue;
    const at = Date.parse(detected.deployedAt);
    if (at <= after || at >= before) continue;
    if (newest && at <= Date.parse(newest.deployedAt)) continue;
    newest = { deployedAt: detected.deployedAt, origin: detected.origin };
  }
  return newest;
}

// Corpo de `POST environments/:env/deploy-notice/dismiss` ("Foi engano"): a reserva e a hora do
// deploy que a pessoa viu. Um deploy mais novo, que ela ainda não viu, não é dispensado.
export const dismissDeployNoticeSchema = z.object({
  expectedReservationId: z.guid('Identificador de reserva inválido.'),
  deployAt: z.iso.datetime({ error: 'Informe a data do deploy.' }),
});

export type DismissDeployNoticeInput = z.infer<typeof dismissDeployNoticeSchema>;

/** O texto do aviso, no card do board e no modal do ambiente. */
export const RESERVED_DEPLOY_NOTICE =
  'Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?';

export const DISMISS_FORBIDDEN = 'Só quem reservou ou um admin pode dispensar este aviso.';
