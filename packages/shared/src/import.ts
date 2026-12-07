// Importação de serviços e ambientes da plataforma (história 09 da fase 2). A pessoa escolhe o que
// quer na lista sugerida; nada é criado sem esta confirmação.
import { z } from 'zod';
import {
  ENVIRONMENT_LIMIT,
  environmentInputSchema,
  environmentSchema,
  SERVICE_LIMIT,
  serviceSchema,
} from './settings';

const REPOSITORY_ID_MAX = 200;

// Corpo de `POST import/services`: só diz quais repositórios. Nome, endereço e branch base vêm da
// plataforma, lidos de novo pela API, nunca do corpo.
export const serviceImportInputSchema = z.object({
  repositories: z
    .array(
      z
        .string({ error: 'Escolha ao menos um repositório.' })
        .trim()
        .min(1, 'Escolha ao menos um repositório.')
        .max(REPOSITORY_ID_MAX, 'O caminho do repositório é longo demais.'),
      { error: 'Escolha ao menos um repositório.' },
    )
    .min(1, 'Escolha ao menos um repositório.')
    // Repetidos viram um só, sem recusar: o mesmo repositório marcado duas vezes é um pedido só.
    .transform((ids) => [...new Set(ids)])
    .pipe(
      z
        .array(z.string())
        .max(SERVICE_LIMIT, `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`),
    ),
});
export type ServiceImportInput = z.infer<typeof serviceImportInputSchema>;

// Resposta de `POST import/services`: os serviços criados e os repositórios que já eram serviços.
export const serviceImportResultSchema = z.object({
  created: z.array(serviceSchema),
  skipped: z.array(z.string()),
});
export type ServiceImportResult = z.infer<typeof serviceImportResultSchema>;

// Corpo de `POST import/environments`: cada item passa pelas mesmas regras do cadastro manual.
export const environmentImportInputSchema = z.object({
  items: z
    .array(environmentInputSchema, { error: 'Escolha ao menos um ambiente.' })
    .min(1, 'Escolha ao menos um ambiente.')
    .max(ENVIRONMENT_LIMIT, `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`)
    .refine(
      (items) => new Set(items.map((item) => item.name.toLowerCase())).size === items.length,
      'A lista de ambientes tem nomes repetidos.',
    ),
});
export type EnvironmentImportInput = z.infer<typeof environmentImportInputSchema>;

// Resposta de `POST import/environments`: os ambientes criados.
export const environmentImportResultSchema = z.object({
  created: z.array(environmentSchema),
});
export type EnvironmentImportResult = z.infer<typeof environmentImportResultSchema>;

// Resposta de `GET import/environments`. `name` é como a plataforma chama o ambiente; `services`
// são os serviços do projeto cujo repositório o tem; `imported`, se já existe um ambiente ativo
// com esse nome (ou esse "ambiente no pipeline"). `failed` são os serviços que a plataforma não
// respondeu: a lista vale só para os outros. `ignored` conta nomes que não servem como nome de
// ambiente.
export const environmentSuggestionsSchema = z.object({
  environments: z.array(
    z.object({
      name: z.string(),
      services: z.array(z.string()),
      imported: z.boolean(),
    }),
  ),
  failed: z.array(z.string()),
  ignored: z.number().int().min(0),
});
export type EnvironmentSuggestions = z.infer<typeof environmentSuggestionsSchema>;
