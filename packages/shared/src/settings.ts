// Configurações de um projeto: serviços, ambientes e regras. A API valida a entrada e o
// formulário avisa o erro com os mesmos schemas.
import { z } from 'zod';
import { durationSchema } from './duration';
import { TEXT_PATTERN } from './team';
import { TICKET_REGEX_INVALID, TICKET_REGEX_REQUIRED, validateTicketRegex } from './ticket';

export const SERVICE_LIMIT = 50;
// Conta só os ambientes ativos; os arquivados ficam de fora. A API recusa a criação além disso, e
// as listas de resposta não têm `.max`: um projeto que já passe do limite continua listando.
export const ENVIRONMENT_LIMIT = 50;

const SERVICE_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`;

// Mensagens de um campo de texto. `subject` abre a frase: "O nome do serviço", "A branch base".
function textMessages(subject: string, max: number) {
  return {
    tooLong: `${subject} pode ter no máximo ${max} caracteres.`,
    invalid: `${subject} tem caracteres que não são permitidos.`,
  };
}

// Teto do nome como chega, com folga para espaços nas pontas e acentos escritos separados.
const RAW_NAME_MAX = 400;

// Nome de serviço ou de ambiente. O NFC junta a letra e o acento escritos separados, para o
// mesmo nome não virar dois no banco. A caixa fica como foi digitada.
function itemNameSchema(subject: string, required: string) {
  const max = 40;
  const { tooLong, invalid } = textMessages(subject, max);
  return (
    z
      .string({ error: required })
      // Vem antes do NFC, que em dezenas de milhares de acentos seguidos leva perto de um segundo.
      // O `abort` encerra a validação aqui: sem ele, as etapas seguintes rodariam mesmo assim.
      .max(RAW_NAME_MAX, { abort: true, error: tooLong })
      .trim()
      .normalize('NFC')
      .min(1, required)
      .max(max, tooLong)
      .regex(TEXT_PATTERN, invalid)
  );
}

function requiredTextSchema(subject: string, max: number, required: string) {
  const { tooLong, invalid } = textMessages(subject, max);
  return z
    .string({ error: required })
    .trim()
    .min(1, required)
    .max(max, tooLong)
    .regex(TEXT_PATTERN, invalid);
}

// Campo que pode ficar sem valor: vazio ou `null` saem como `null`.
function optionalTextSchema(subject: string, max: number) {
  const { tooLong, invalid } = textMessages(subject, max);
  return z
    .string({ error: invalid })
    .trim()
    .max(max, tooLong)
    .regex(TEXT_PATTERN, invalid)
    .nullable()
    .transform((value) => value || null);
}

// Um serviço como a API o devolve. Campos que não estão aqui são descartados.
export const serviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  repository: z.string().nullable(),
  baseBranch: z.string(),
  order: z.number().int(),
});

// Resposta de `GET services` e de `PUT services/order`.
export const serviceListSchema = z.array(serviceSchema);

// Corpo de `POST services` e de `PATCH services/:id`.
export const serviceInputSchema = z.object({
  name: itemNameSchema('O nome do serviço', 'Informe o nome do serviço.'),
  repository: optionalTextSchema('O repositório', 140),
  baseBranch: requiredTextSchema('A branch base', 120, 'Informe a branch base.'),
});

// Corpo de `PUT services/order`: todos os serviços do projeto, na ordem desejada.
export const serviceOrderSchema = z.object({
  ids: z
    .array(z.guid('Identificador de serviço inválido.'), { error: 'Informe a ordem dos serviços.' })
    .max(SERVICE_LIMIT, SERVICE_LIMIT_MESSAGE)
    .refine((ids) => new Set(ids).size === ids.length, 'A lista de serviços tem itens repetidos.'),
});

export const envTypeSchema = z.enum(['internal', 'external', 'base'], { error: 'Escolha o tipo.' });

export type EnvType = z.infer<typeof envTypeSchema>;

export const ENV_TYPE_LABEL: Record<EnvType, string> = {
  internal: 'Interno',
  external: 'Externo',
  base: 'Base',
};

// Um ambiente como a API o devolve.
export const environmentSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  type: envTypeSchema,
  githubEnvironment: z.string().nullable(),
});

// Resposta de `GET environments`.
export const environmentListSchema = z.array(environmentSchema);

// Corpo de `POST environments` e de `PATCH environments/:env`.
export const environmentInputSchema = z.object({
  name: itemNameSchema('O nome do ambiente', 'Informe o nome do ambiente.'),
  type: envTypeSchema,
  githubEnvironment: optionalTextSchema('O GitHub environment', 80),
});

const ticketRegexSchema = z
  .string({ error: TICKET_REGEX_REQUIRED })
  .trim()
  .superRefine((pattern, context) => {
    // O motor de regex aceita caracteres invisíveis, mas eles não passam em texto nenhum.
    const message = TEXT_PATTERN.test(pattern)
      ? validateTicketRegex(pattern)
      : TICKET_REGEX_INVALID;
    if (message) context.addIssue({ code: 'custom', message });
  });

// Corpo de `PUT rules` e resposta de `GET rules` e `PUT rules`.
export const rulesSchema = z.object({
  ticketRegex: ticketRegexSchema,
  defaultDuration: durationSchema,
  validateConsistency: z.boolean({ error: 'Informe se a consistência deve ser validada.' }),
});

export type Service = z.infer<typeof serviceSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type ServiceOrderInput = z.infer<typeof serviceOrderSchema>;
export type Environment = z.infer<typeof environmentSchema>;
export type EnvironmentInput = z.infer<typeof environmentInputSchema>;
export type Rules = z.infer<typeof rulesSchema>;
