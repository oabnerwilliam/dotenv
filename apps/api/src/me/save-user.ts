import { randomUUID } from 'node:crypto';
import type { VerifiedToken } from '../auth/token-verifier';
import type { Prisma } from '../generated/prisma/client';

// Cria ou atualiza a pessoa com o e-mail verificado. Procura pelo e-mail (a conta no Supabase
// pode ter sido recriada, com outro id) e pelo id da conta (o e-mail pode ter mudado). Chamar
// dentro de uma transação.
export async function saveUser(tx: Prisma.TransactionClient, auth: VerifiedToken, email: string) {
  const data = {
    supabaseId: auth.supabaseId,
    email,
    name: auth.name,
    avatarUrl: auth.avatarUrl,
  };
  const byEmail = await tx.user.findUnique({ where: { email } });
  const byAccount = await tx.user.findUnique({ where: { supabaseId: auth.supabaseId } });

  // E-mail e conta em pessoas diferentes: vale a do e-mail (ADR 0003). A outra é desligada da
  // conta antes, porque `supabaseId` é único. O filtro vai na própria gravação: quem tem vínculo
  // nunca é desligado, e nesse caso o banco recusa a atualização abaixo.
  if (byEmail && byAccount && byEmail.id !== byAccount.id) {
    await tx.user.updateMany({
      where: { id: byAccount.id, membership: null },
      data: { supabaseId: randomUUID() },
    });
  }
  const existing = byEmail ?? byAccount;

  return existing ? tx.user.update({ where: { id: existing.id }, data }) : tx.user.create({ data });
}
