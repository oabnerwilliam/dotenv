import { z } from 'zod';
import { slugSchema, TEXT_PATTERN } from './team';

// Entrar em uma equipe (fase 4, história 01c): busca por nome e pedido de entrada. O que depende
// do papel (convite recebido, aprovação) fica em `members.ts`.

/** Quantas letras a busca por nome exige: menos que isso devolveria equipes demais. */
export const SEARCH_MIN = 3;

const SEARCH_MAX = 60;

/** Quantos resultados a busca devolve, no máximo. */
export const SEARCH_LIMIT = 10;

/** Convites pendentes e pedidos pendentes que uma equipe pode ter por vez, cada um. */
export const PENDING_LIMIT = 50;

/** O pedido de uma pessoa para uma mesma equipe é recusado depois de tantos em 24 horas. */
export const REQUESTS_PER_DAY = 5;

// Query string de `GET /teams/search`. O texto é limpo antes de contar as letras.
export const searchQuerySchema = z.object({
  q: z
    .string({ error: `Digite pelo menos ${SEARCH_MIN} letras.` })
    .trim()
    .min(SEARCH_MIN, `Digite pelo menos ${SEARCH_MIN} letras.`)
    .max(SEARCH_MAX, `Use no máximo ${SEARCH_MAX} caracteres.`)
    .regex(TEXT_PATTERN, 'A busca tem caracteres que não são permitidos.'),
});

// Uma equipe da busca: só o que a pessoa precisa para reconhecê-la e pedir. Campos que não
// estão aqui são descartados.
export const teamSearchResultSchema = z.object({ name: z.string(), slug: z.string() });

// Resposta de `GET /teams/search`.
export const teamSearchSchema = z.array(teamSearchResultSchema);

// Corpo de `POST /join-requests`: a equipe é pedida pelo endereço, que a busca devolve.
export const createJoinRequestSchema = z.object({ slug: slugSchema });

// O pedido como quem pediu o vê: para qual equipe e desde quando. Vem dentro do `GET /me` e é a
// resposta de `POST /join-requests`.
export const ownJoinRequestSchema = z.object({
  id: z.string(),
  team: teamSearchResultSchema,
  createdAt: z.iso.datetime(),
});

// O pedido como o admin o vê: quem pediu. A foto vem do provedor de login e pode não existir.
export const joinRequestSchema = z.object({
  id: z.string(),
  user: z.object({ name: z.string(), email: z.string(), avatarUrl: z.string().nullable() }),
  createdAt: z.iso.datetime(),
});

// Resposta de `GET /join-requests`: os pendentes, do mais antigo para o mais novo.
export const joinRequestsSchema = z.array(joinRequestSchema);

// Corpo de `PATCH /team`: por enquanto, só se a equipe aparece na busca.
export const updateTeamSchema = z.object({ discoverable: z.boolean() });

export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type TeamSearchResult = z.infer<typeof teamSearchResultSchema>;
export type CreateJoinRequestInput = z.infer<typeof createJoinRequestSchema>;
export type OwnJoinRequest = z.infer<typeof ownJoinRequestSchema>;
export type JoinRequest = z.infer<typeof joinRequestSchema>;
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
