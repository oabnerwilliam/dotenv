// Conexões da equipe com plataformas de código e de tarefas (fase 2). A API valida a entrada e o
// formulário avisa o erro com os mesmos schemas. Aqui não há nome de plataforma: ele é dado, vindo
// do registro de provedores da API.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';
import { textMessages } from './text';

// Por equipe: evita abuso e mantém a lista legível.
export const CONNECTION_LIMIT = 20;
export const CONNECTION_NAME_MAX = 60;
export const CONNECTION_TOKEN_MAX = 4096;
const RAW_NAME_MAX = 400;
const BASE_URL_MAX = 300;

export const connectionKindSchema = z.enum(['code', 'tracker'], { error: 'Escolha o tipo.' });
export type ConnectionKind = z.infer<typeof connectionKindSchema>;

export const CONNECTION_KIND_LABEL: Record<ConnectionKind, string> = {
  code: 'Código',
  tracker: 'Tarefas',
};

export const connectionStateSchema = z.enum([
  'unchecked',
  'ok',
  'invalid_credential',
  'no_access',
  'rate_limited',
]);
export type ConnectionState = z.infer<typeof connectionStateSchema>;

export const CONNECTION_STATE_LABEL: Record<ConnectionState, string> = {
  unchecked: 'Ainda não testada',
  ok: 'Conectada',
  invalid_credential: 'Token inválido',
  no_access: 'Sem acesso',
  rate_limited: 'Limite atingido',
};

// O identificador da plataforma é validado pela API contra o registro; aqui só o formato.
export const providerIdSchema = z
  .string({ error: 'Escolha a plataforma.' })
  .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Escolha a plataforma.');

const nameSchema = (() => {
  const required = 'Informe o nome da conexão.';
  const { tooLong, invalid } = textMessages('O nome da conexão', CONNECTION_NAME_MAX);
  return z
    .string({ error: required })
    .max(RAW_NAME_MAX, { abort: true, error: tooLong })
    .trim()
    .normalize('NFC')
    .min(1, required)
    .max(CONNECTION_NAME_MAX, tooLong)
    .regex(TEXT_PATTERN, invalid);
})();

// Só a forma: https, sem usuário nem senha. O que o endereço alcança (rede interna, metadados de
// nuvem) é conferido pela API, que resolve o nome.
const baseUrlSchema = z
  .string({ error: 'Informe um endereço válido, como https://git.acme.example.' })
  .trim()
  .max(BASE_URL_MAX, `O endereço base pode ter no máximo ${BASE_URL_MAX} caracteres.`)
  .nullable()
  .superRefine((value, ctx) => {
    if (!value) return;
    // `z.url()` confere a forma; o pacote não tem os tipos globais de `URL`, então o resto é texto.
    if (!z.url().safeParse(value).success) {
      ctx.addIssue({
        code: 'custom',
        message: 'Informe um endereço válido, como https://git.acme.example.',
      });
    } else if (!/^https:\/\//i.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'O endereço base precisa usar https.' });
    } else if (/^https:\/\/[^/?#]*@/i.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'O endereço base não pode ter usuário nem senha.' });
    }
  })
  .transform((value) => value || null);

// Token em ASCII visível, sem espaço. A mensagem nunca repete o valor.
const tokenSchema = z
  .string({ error: 'Informe o token de acesso.' })
  .trim()
  .min(1, { abort: true, error: 'Informe o token de acesso.' })
  .max(CONNECTION_TOKEN_MAX, `O token pode ter no máximo ${CONNECTION_TOKEN_MAX} caracteres.`)
  .regex(/^[\x21-\x7E]+$/, 'O token tem espaços ou caracteres que não são permitidos.');

// Corpo de `POST /connections`.
export const connectionCreateSchema = z.object({
  kind: connectionKindSchema,
  provider: providerIdSchema,
  name: nameSchema,
  baseUrl: baseUrlSchema.default(null),
  token: tokenSchema,
});
export type ConnectionCreate = z.infer<typeof connectionCreateSchema>;

// Corpo de `PATCH /connections/:id`. Tipo e plataforma não mudam. Token ausente ou vazio mantém o
// salvo.
export const connectionUpdateSchema = z.object({
  name: nameSchema,
  baseUrl: baseUrlSchema.default(null),
  // Aparado antes: um campo só com espaços conta como vazio, e vazio mantém o token salvo.
  token: z
    .string()
    .trim()
    .pipe(z.union([z.literal('').transform(() => undefined), tokenSchema]))
    .optional(),
});
export type ConnectionUpdate = z.infer<typeof connectionUpdateSchema>;

// Uma conexão como a API a devolve: nunca traz a credencial. Campos que não estão aqui são
// descartados.
export const connectionViewSchema = z.object({
  id: z.string(),
  kind: connectionKindSchema,
  provider: z.string(),
  providerName: z.string(),
  name: z.string(),
  baseUrl: z.string().nullable(),
  state: connectionStateSchema,
  lastCheckedAt: z.string().nullable(),
});
export type ConnectionView = z.infer<typeof connectionViewSchema>;

export const connectionListSchema = z.array(connectionViewSchema);

// Uma plataforma que o .env sabe ler, vinda do registro de provedores.
export const providerInfoSchema = z.object({
  id: z.string(),
  kind: connectionKindSchema,
  displayName: z.string(),
  acceptsBaseUrl: z.boolean(),
  // A plataforma não tem endereço único (por exemplo, um site por empresa): o endereço base é
  // obrigatório.
  requiresBaseUrl: z.boolean(),
  // Padrão do código do ticket desta plataforma de tarefas (a tela de Regras o sugere). Nulo nas
  // plataformas de código.
  defaultTicketRegex: z.string().nullable(),
  // Como preencher o token quando a plataforma pede um formato próprio; nulo = sem orientação extra.
  tokenHint: z.string().nullable(),
  // A plataforma tem adaptador: "Testar conexão" e as listas funcionam.
  canTest: z.boolean(),
});
export type ProviderInfo = z.infer<typeof providerInfoSchema>;

export const providerListSchema = z.array(providerInfoSchema);

// Um repositório da conexão de código, como o adaptador o lista. `externalId` é o caminho que a
// plataforma usa (cada adaptador define o formato) e é o que o serviço guarda.
export const repositoryRefSchema = z.object({
  externalId: z.string(),
  name: z.string(),
  url: z.string(),
  defaultBranch: z.string(),
});
export type RepositoryRef = z.infer<typeof repositoryRefSchema>;

// Resposta de `GET /projects/:project/repositories`. `complete` falso: há mais repositórios do
// que os listados (quem compara não pode afirmar que um caminho não existe).
export const repositoryListSchema = z.object({
  repositories: z.array(repositoryRefSchema),
  complete: z.boolean(),
});
export type RepositoryList = z.infer<typeof repositoryListSchema>;
