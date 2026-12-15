import type { Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';

// As regras de quem pode criar uma equipe (fase 4, história 01b), em um lugar só: o `POST /team`
// decide com elas e o `GET /me` diz à tela se a opção "Criar equipe" está liberada. O e-mail vem
// sempre da conferência no Supabase (ADR 0002), nunca do token.

/**
 * A chave de abertura está ligada ou a conta é a do dono do app. O dono dispensa a chave, não o
 * limite por conta.
 */
export function mayCreateTeams(
  env: Pick<Env, 'OPEN_TEAMS' | 'OWNER_EMAIL'>,
  email: string,
): boolean {
  return env.OPEN_TEAMS || email === env.OWNER_EMAIL;
}

/**
 * A pessoa já criou o máximo de equipes. Conta tudo o que ela criou, mesmo as equipes das quais
 * saiu: sem isso, criar, sair e criar de novo seria um laço sem fim. A equipe de antes da fase 4
 * não tem criador e não conta. E-mail e conta valem os dois (ADR 0003): a pessoa pode estar em
 * duas linhas de `User`.
 */
export async function creationLimitReached(
  db: Prisma.TransactionClient,
  env: Pick<Env, 'TEAM_CREATION_LIMIT'>,
  email: string,
  supabaseId: string,
): Promise<boolean> {
  const created = await db.team.count({
    where: { createdBy: { OR: [{ email }, { supabaseId }] } },
  });
  return created >= env.TEAM_CREATION_LIMIT;
}
