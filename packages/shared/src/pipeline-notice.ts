// Aviso do pipeline (fase 2): o sistema de publicação da empresa avisa o .env, no fim de cada
// deploy, o que foi para onde. Aqui ficam o corpo do aviso, o formato do token de ingestão e o
// que a tela recebe. Nenhum nome de plataforma: os trechos por plataforma vêm prontos da API.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';
import { textMessages } from './text';

export const NOTICE_ENVIRONMENT_MAX = 100;
export const NOTICE_SERVICE_MAX = 100;
export const NOTICE_BRANCH_MAX = 255;
// Mais que isso, as observações mais antigas do projeto saem: um token vazado não enche o banco.
export const OBSERVATIONS_PER_PROJECT = 500;
// Quantas a tela mostra.
export const OBSERVATIONS_SHOWN = 20;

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

// Resposta de gerar (ou gerar de novo) o token.
export const ingestTokenCreatedSchema = z.object({
  token: z.string(),
  state: ingestTokenStateSchema,
});
export type IngestTokenCreated = z.infer<typeof ingestTokenCreatedSchema>;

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
});
export type DeployObservation = z.infer<typeof deployObservationSchema>;

// Um trecho pronto para colar no pipeline. O rótulo ("nome da plataforma de pipeline") vem da API.
export const pipelineSnippetSchema = z.object({
  id: z.string(),
  label: z.string(),
  language: z.string(),
  code: z.string(),
});
export type PipelineSnippet = z.infer<typeof pipelineSnippetSchema>;

// Resposta de `GET /projects/:project/pipeline-notice`.
export const pipelineNoticeViewSchema = z.object({
  token: ingestTokenStateSchema,
  // O endereço que o pipeline chama.
  endpoint: z.string(),
  observations: z.array(deployObservationSchema),
  snippets: z.array(pipelineSnippetSchema),
});
export type PipelineNoticeView = z.infer<typeof pipelineNoticeViewSchema>;
