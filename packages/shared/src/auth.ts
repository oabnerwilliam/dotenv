import { z } from 'zod';
import { ownJoinRequestSchema } from './join-request';

export const roleSchema = z.enum(['admin', 'member']);

export type Role = z.infer<typeof roleSchema>;

// Só para comparar e gravar: " Dono@Acme.example " e "dono@acme.example" são a mesma pessoa.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** O nome que a API usa para quem não tem nome no provedor de login. */
export const NO_NAME = 'Sem nome';

// Resposta de `GET /me`. O `state` decide quais campos existem e para onde o app leva a pessoa:
// - `member`: tem equipe.
// - `no_team`: e-mail verificado pelo Google e sem equipe. Escolhe entre entrar em uma e criar a
//   sua; `canCreateTeam` diz se a criação está liberada para esta conta agora (chave de abertura
//   ligada ou conta do dono, e limite por conta ainda não alcançado).
// - `email_unverified`: o Google não confirmou o e-mail. Nenhuma opção é oferecida.
export const meSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('member'),
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      avatarUrl: z.string().nullable(),
    }),
    // `discoverable`: a equipe aparece na busca por nome (um admin libera; nasce oculta).
    team: z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      discoverable: z.boolean(),
    }),
    role: roleSchema,
    // `null` quando a equipe não tem projeto ativo.
    defaultProjectSlug: z.string().nullable(),
  }),
  z.object({
    state: z.literal('no_team'),
    email: z.string(),
    canCreateTeam: z.boolean(),
    // Quantos convites pendentes o e-mail tem; a lista vem de `GET /me/invites`.
    inviteCount: z.number().int().min(0),
    // O pedido de entrada pendente da pessoa, se houver (só um por vez).
    joinRequest: ownJoinRequestSchema.nullable(),
  }),
  z.object({ state: z.literal('email_unverified'), email: z.string() }),
]);

export type Me = z.infer<typeof meSchema>;
