import { IdentityVerifier } from '../auth/identity-verifier';
import { alreadyInTeam } from '../auth/access-errors';
import type { VerifiedToken } from '../auth/token-verifier';
import { AppError } from '../common/app-error';
import type { Prisma } from '../generated/prisma/client';

// Quem quer entrar em uma equipe: toda rota daqui exige o e-mail verificado pelo Google (spec da
// fase 4, anti-objetivos). O e-mail vem do Supabase (ADR 0002), nunca do token.

/** O e-mail verificado da conta; sem ele, a pessoa não pode fazer nada daqui. */
export async function requireVerifiedEmail(
  identity: IdentityVerifier,
  auth: VerifiedToken,
): Promise<string> {
  const email = await identity.verifiedEmail(auth.supabaseId);
  if (!email) {
    throw new AppError('FORBIDDEN', 'Confirme o e-mail da sua conta Google para continuar.');
  }
  return email;
}

/**
 * Recusa quem já tem equipe. Sem filtro por equipe de propósito: a pergunta é se a pessoa tem
 * vínculo em qualquer uma. E-mail e conta valem os dois (ADR 0003).
 */
export async function assertNoTeam(
  db: Prisma.TransactionClient,
  email: string,
  supabaseId: string,
): Promise<void> {
  const linked = await db.membership.findFirst({
    where: { user: { OR: [{ email }, { supabaseId }] } },
    select: { id: true },
  });
  if (linked) throw alreadyInTeam();
}
