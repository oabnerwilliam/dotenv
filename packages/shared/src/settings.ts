// Configurações de um projeto: serviços, ambientes e regras. A API valida a entrada e o
// formulário avisa o erro com os mesmos schemas.
import { z } from 'zod';
import { durationSchema } from './duration';
import { TEXT_PATTERN } from './team';
import { optionalTextSchema, textMessages } from './text';
import { TICKET_REGEX_INVALID, TICKET_REGEX_REQUIRED, validateTicketRegex } from './ticket';

export const SERVICE_LIMIT = 50;
// Conta só os ambientes ativos; os arquivados ficam de fora. A API recusa a criação além disso, e
// as listas de resposta não têm `.max`: um projeto que já passe do limite continua listando.
export const ENVIRONMENT_LIMIT = 50;

// A versão que o formulário viu. Faltar é erro: sem ela não há como saber se algo mudou.
const versionSchema = z
  .number({ error: 'Informe a versão que você viu.' })
  .int('Informe a versão que você viu.')
  .min(0, 'Informe a versão que você viu.');

const SERVICE_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`;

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

const REPOSITORY_URL_MAX = 300;

// Só a forma: https, sem usuário nem senha. Opcional; vazio vira `null`.
const repositoryUrlSchema = z
  .string({ error: 'Informe um endereço válido, como https://git.acme.example/acme/ui.' })
  .trim()
  .max(
    REPOSITORY_URL_MAX,
    `O endereço do repositório pode ter no máximo ${REPOSITORY_URL_MAX} caracteres.`,
  )
  .nullable()
  .superRefine((value, ctx) => {
    if (!value) return;
    if (!z.url().safeParse(value).success) {
      ctx.addIssue({
        code: 'custom',
        message: 'Informe um endereço válido, como https://git.acme.example/acme/ui.',
      });
    } else if (!/^https:\/\//i.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'O endereço do repositório precisa usar https.' });
    } else if (/^https:\/\/[^/?#]*@/i.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message: 'O endereço do repositório não pode ter usuário nem senha.',
      });
    }
  })
  .transform((value) => value || null);

// Um serviço como a API o devolve. Campos que não estão aqui são descartados.
export const serviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  repositoryExternalId: z.string().nullable(),
  repositoryUrl: z.string().nullable(),
  baseBranch: z.string(),
  order: z.number().int(),
  // Sobe a cada edição do serviço (não a mudança de ordem): quem edita envia a que viu.
  version: z.number().int(),
});

// Resposta de `GET services` e de `PUT services/order`.
export const serviceListSchema = z.array(serviceSchema);

// Corpo de `POST services` e de `PATCH services/:id`.
export const serviceInputSchema = z.object({
  name: itemNameSchema('O nome do serviço', 'Informe o nome do serviço.'),
  repositoryExternalId: optionalTextSchema('O caminho do repositório', 200),
  repositoryUrl: repositoryUrlSchema,
  baseBranch: requiredTextSchema('A branch base', 120, 'Informe a branch base.'),
});

// Corpo de `PATCH services/:id`: os campos e a versão do serviço que a pessoa viu ao abrir o
// formulário. Se outra pessoa o editou depois, a API recusa (409).
export const serviceUpdateSchema = serviceInputSchema.extend({ version: versionSchema });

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
  pipelineEnvironment: z.string().nullable(),
  // Sobe a cada edição do cadastro: quem edita envia a que viu. É outra contagem que a da
  // edição dos dados do ambiente (`EnvironmentView.version`).
  settingsVersion: z.number().int(),
});

// Resposta de `GET environments`.
export const environmentListSchema = z.array(environmentSchema);

// Corpo de `POST environments` e de `PATCH environments/:env`.
export const environmentInputSchema = z.object({
  name: itemNameSchema('O nome do ambiente', 'Informe o nome do ambiente.'),
  type: envTypeSchema,
  pipelineEnvironment: optionalTextSchema('O ambiente no pipeline', 80),
});

// Corpo de `PATCH environments/:env`: os campos e a versão do cadastro que a pessoa viu.
export const environmentUpdateSchema = environmentInputSchema.extend({ version: versionSchema });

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

// As três regras, como se digitam: o formulário das Regras.
export const rulesSchema = z.object({
  ticketRegex: ticketRegexSchema,
  defaultDuration: durationSchema,
  validateConsistency: z.boolean({ error: 'Informe se a consistência deve ser validada.' }),
});

// Corpo de `PUT rules`: as regras e a versão que a pessoa viu ao abrir a tela.
export const rulesUpdateSchema = rulesSchema.extend({ version: versionSchema });

// Resposta de `GET rules` e `PUT rules`: as regras, a versão e o padrão que a conexão de tarefas
// do projeto sugere (nulo sem conexão de tarefas).
export const rulesResponseSchema = rulesSchema.extend({
  version: z.number().int(),
  suggestedTicketRegex: z.string().nullable(),
});

export type Service = z.infer<typeof serviceSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type ServiceUpdate = z.infer<typeof serviceUpdateSchema>;
export type ServiceOrderInput = z.infer<typeof serviceOrderSchema>;
export type Environment = z.infer<typeof environmentSchema>;
export type EnvironmentInput = z.infer<typeof environmentInputSchema>;
export type EnvironmentUpdate = z.infer<typeof environmentUpdateSchema>;
export type Rules = z.infer<typeof rulesSchema>;
export type RulesUpdate = z.infer<typeof rulesUpdateSchema>;
export type RulesResponse = z.infer<typeof rulesResponseSchema>;
