// Aviso do pipeline (fase 2): o sistema de publicação da empresa avisa o .env, no fim de cada
// deploy, o que foi para onde. Aqui ficam o corpo do aviso, o formato do token de ingestão e o
// que a tela recebe. Nenhum nome de plataforma: os trechos por plataforma vêm prontos da API.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';
import { textMessages } from './text';

export const NOTICE_ENVIRONMENT_MAX = 100;
export const NOTICE_SERVICE_MAX = 100;
export const NOTICE_BRANCH_MAX = 255;
// Mais que isso, as observações mais antigas do projeto saem, contadas por fonte (aviso do pipeline
// e leitura da plataforma): um token vazado não enche o banco nem apaga as leituras, e muitos deploys
// lidos não apagam os avisos.
export const OBSERVATIONS_PER_SOURCE = 500;
// Quantos deploys a tela mostra por página.
export const OBSERVATIONS_PAGE_SIZE = 5;

// Repositórios que o admin autoriza a avisar o projeto pela identidade do job (sem token). O
// cabeçalho diz a qual projeto o aviso se destina: o JWT diz o repositório, não o projeto.
export const INGEST_REPOSITORIES_MAX = 10;
export const INGEST_REPOSITORY_NAME_MAX = 200;
export const PROJECT_ID_HEADER = 'x-project-id';

// O prefixo identifica o token num repositório ou num log (e em varreduras de segredo); depois vêm
// 32 bytes aleatórios em base64url, sem preenchimento.
export const INGEST_TOKEN_PREFIX = 'envp_';
export const INGEST_TOKEN_PATTERN = /^envp_[A-Za-z0-9_-]{43}$/;

// Texto recebido de fora: aparado, normalizado e sem caracteres de controle. O tamanho bruto é
// limitado antes de aparar, para um texto enorme não ser processado à toa.
function requiredText(subject: string, required: string, max: number) {
  const { tooLong, invalid } = textMessages(subject, max);
  return z
    .string({ error: required })
    .max(max * 4, { abort: true, error: tooLong })
    .trim()
    .normalize('NFC')
    .min(1, required)
    .max(max, tooLong)
    .regex(TEXT_PATTERN, invalid);
}

// Vazio ou `null` saem como ausentes, para o pipeline poder mandar o campo em branco.
function blankToAbsent<T extends z.ZodType<unknown, string>>(inner: T) {
  return z
    .union([
      z.null().transform(() => undefined),
      z
        .string()
        .trim()
        .pipe(z.union([z.literal('').transform(() => undefined), inner])),
    ])
    .optional();
}

const commitSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{7,64}$/, 'O commit precisa ter de 7 a 64 caracteres hexadecimais.')
  .transform((value) => value.toLowerCase());

const deployedAtSchema = z.iso
  .datetime({
    offset: true,
    error: 'A hora precisa ser uma data e hora completa, como 2026-12-06T10:30:00Z.',
  })
  .transform((value) => new Date(value).toISOString());

// Corpo de `POST /ingest/deploys`. `environment` é o ambiente como o pipeline o chama. Campos que
// não estão aqui são descartados.
export const deployNoticeSchema = z.object({
  environment: requiredText('O ambiente', 'Informe o ambiente.', NOTICE_ENVIRONMENT_MAX),
  service: requiredText('O serviço', 'Informe o serviço.', NOTICE_SERVICE_MAX),
  branch: requiredText('A branch', 'Informe a branch.', NOTICE_BRANCH_MAX),
  commit: blankToAbsent(commitSchema),
  deployedAt: blankToAbsent(deployedAtSchema),
});
export type DeployNotice = z.infer<typeof deployNoticeSchema>;

// Resposta do aviso aceito: se o ambiente e o serviço enviados foram ligados aos cadastrados.
export const deployNoticeResultSchema = z.object({
  id: z.string(),
  environmentMatched: z.boolean(),
  serviceMatched: z.boolean(),
});
export type DeployNoticeResult = z.infer<typeof deployNoticeResultSchema>;

// O estado do token do projeto. O valor nunca está aqui: só quem o gera o vê, uma vez.
export const ingestTokenStateSchema = z.object({
  exists: z.boolean(),
  prefix: z.string().nullable(),
  createdAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
});
export type IngestTokenState = z.infer<typeof ingestTokenStateSchema>;

// Pedido de gerar o token. Sem `replace`, a API recusa (409) se já existe um: assim quem tem a
// tela desatualizada não troca, sem saber, o token que outro admin acabou de gerar.
export const generateIngestTokenSchema = z.object({ replace: z.boolean().default(false) });
export type GenerateIngestToken = z.infer<typeof generateIngestTokenSchema>;

// Resposta de gerar (ou gerar de novo) o token.
export const ingestTokenCreatedSchema = z.object({
  token: z.string(),
  state: ingestTokenStateSchema,
});
export type IngestTokenCreated = z.infer<typeof ingestTokenCreatedSchema>;

export const observationSourceSchema = z.enum(['pipeline', 'code']);
export type ObservationSource = z.infer<typeof observationSourceSchema>;

// Um aviso recebido, como a tela o mostra. Ambiente e serviço são o que o pipeline mandou.
export const deployObservationSchema = z.object({
  id: z.string(),
  receivedAt: z.string(),
  deployedAt: z.string(),
  environment: z.string(),
  service: z.string(),
  branch: z.string(),
  commit: z.string().nullable(),
  environmentMatched: z.boolean(),
  serviceMatched: z.boolean(),
  // Quem contou o deploy: o aviso do pipeline ou a leitura direta da plataforma de código.
  source: observationSourceSchema,
});
export type DeployObservation = z.infer<typeof deployObservationSchema>;

// A última página possível: tudo o que um projeto guarda, das duas origens.
export const OBSERVATIONS_MAX_PAGE = Math.ceil(
  (OBSERVATIONS_PER_SOURCE * observationSourceSchema.options.length) / OBSERVATIONS_PAGE_SIZE,
);

// A query de `GET /projects/:project/deploy-observations`. Só dígitos, sem zero à esquerda: nada
// que o banco não deva receber passa daqui.
export const observationPageQuerySchema = z.object({
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/, 'A página precisa ser um número inteiro a partir de 1.')
    .transform(Number)
    .pipe(z.number().max(OBSERVATIONS_MAX_PAGE, 'Essa página não existe.'))
    .default(1),
});
export type ObservationPageQuery = z.infer<typeof observationPageQuerySchema>;

// Uma página dos deploys recentes, do mais novo ao mais antigo. `page` é a devolvida: pedida além
// do fim, vem a última.
export const observationPageSchema = z.object({
  items: z.array(deployObservationSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  pages: z.number().int().min(1),
});
export type ObservationPage = z.infer<typeof observationPageSchema>;

// Por que a última leitura de um serviço falhou: o mesmo vocabulário do estado da conexão.
export const deployReadingReasonSchema = z.enum([
  'invalid_credential',
  'no_access',
  'rate_limited',
  'unavailable',
]);
export type DeployReadingReason = z.infer<typeof deployReadingReasonSchema>;

// A leitura direta da plataforma de código, por serviço. `pending`: ainda não foi lida.
// `available` é falso quando o projeto não tem conexão de código com leitura de deploys.
export const deployReadingSchema = z.object({
  available: z.boolean(),
  services: z.array(
    z.object({
      serviceId: z.string(),
      name: z.string(),
      repository: z.string(),
      status: z.enum(['pending', 'ok', 'error']),
      reason: deployReadingReasonSchema.nullable(),
      readAt: z.string().nullable(),
    }),
  ),
});
export type DeployReading = z.infer<typeof deployReadingSchema>;

// A conferência pedida pelo admin (fase 2, história 28): os passos, na ordem em que rodam.
export const refreshStepSchema = z.enum(['merge', 'deploys', 'tickets']);
export type RefreshStep = z.infer<typeof refreshStepSchema>;

// "Atualizar o board": os nomes dos ambientes liberados e os passos que não foram conferidos.
export const boardRefreshSchema = z.object({
  released: z.array(z.string()),
  failed: z.array(refreshStepSchema),
});
export type BoardRefresh = z.infer<typeof boardRefreshSchema>;

// "Atualizar agora" da aba Código: a leitura, mais o que a regra do merge liberou antes dela. Nos
// passos não conferidos só entram `merge` e `deploys`.
export const codeRefreshSchema = deployReadingSchema.extend(boardRefreshSchema.shape);
export type CodeRefresh = z.infer<typeof codeRefreshSchema>;

// A leitura dos tickets no gerenciador de tarefas, uma por projeto (é o que o sistema guarda).
// `available` é falso quando o projeto não tem conexão de tarefas com leitura. `ticketCount` conta
// as chaves distintas dos ambientes ativos ligados ao gerenciador. `pending`: ainda não foi lida.
export const ticketReadingSchema = z.object({
  available: z.boolean(),
  connectionName: z.string().nullable(),
  ticketCount: z.number().int().nonnegative(),
  status: z.enum(['pending', 'ok', 'error']),
  reason: deployReadingReasonSchema.nullable(),
  readAt: z.string().nullable(),
});
export type TicketReading = z.infer<typeof ticketReadingSchema>;

// Um trecho pronto para colar no pipeline. O rótulo ("nome da plataforma de pipeline") vem da API.
export const pipelineSnippetSchema = z.object({
  id: z.string(),
  label: z.string(),
  language: z.string(),
  code: z.string(),
});
export type PipelineSnippet = z.infer<typeof pipelineSnippetSchema>;

// Pedido de autorizar um repositório a avisar o projeto. `name` é o texto que o admin digitou
// (`dono/nome`); a plataforma confere o formato, e a caixa digitada é guardada para exibir.
export const addIngestRepositorySchema = z.object({
  provider: z.string().min(1).max(40),
  name: requiredText('O repositório', 'Informe o repositório.', INGEST_REPOSITORY_NAME_MAX),
});
export type AddIngestRepository = z.infer<typeof addIngestRepositorySchema>;

// Um repositório autorizado. `confirmed`: o primeiro aviso válido já gravou os números da
// identidade (dali em diante só eles valem). Os números nunca saem da API.
export const ingestRepositorySchema = z.object({
  id: z.string(),
  provider: z.string(),
  providerLabel: z.string(),
  name: z.string(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
  confirmed: z.boolean(),
});
export type IngestRepository = z.infer<typeof ingestRepositorySchema>;

// A identidade do pipeline do projeto. `available` é falso sem o endereço público da API (a
// audiência do JWT) ou sem nenhuma plataforma capaz de verificar; nesse caso as listas vêm vazias.
export const pipelineIdentitySchema = z.object({
  available: z.boolean(),
  // O que o workflow cita no cabeçalho `X-Project-Id`.
  projectId: z.string(),
  providers: z.array(z.object({ id: z.string(), label: z.string() })),
  repositories: z.array(ingestRepositorySchema),
});
export type PipelineIdentity = z.infer<typeof pipelineIdentitySchema>;

// Resposta de `GET /projects/:project/pipeline-notice`.
export const pipelineNoticeViewSchema = z.object({
  token: ingestTokenStateSchema,
  // O endereço que o pipeline chama.
  endpoint: z.string(),
  reading: deployReadingSchema,
  snippets: z.array(pipelineSnippetSchema),
  identity: pipelineIdentitySchema,
});
export type PipelineNoticeView = z.infer<typeof pipelineNoticeViewSchema>;
