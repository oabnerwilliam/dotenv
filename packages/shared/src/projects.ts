import { z } from 'zod';
import { nameSchema, slugSchema } from './team';

// Um projeto como a API o devolve. Campos que não estão aqui são descartados.
export const projectSchema = z.object({ id: z.string(), name: z.string(), slug: z.string() });

// Resposta de `GET /projects`.
export const projectListSchema = z.array(projectSchema);

// Corpo de `POST /projects`.
export const createProjectSchema = z.object({ name: nameSchema('do projeto'), slug: slugSchema });

// Corpo de `PATCH /projects/:project`. Só o nome: o endereço não muda, para não quebrar links.
export const updateProjectSchema = z.object({ name: nameSchema('do projeto') });

export type Project = z.infer<typeof projectSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

const connectionIdSchema = z.guid('Escolha uma conexão válida.').nullable();

// Corpo de `PUT /projects/:project/connections`: as duas escolhas juntas. `null` tira a conexão.
export const projectConnectionsInputSchema = z.object({
  codeConnectionId: connectionIdSchema,
  trackerConnectionId: connectionIdSchema,
});

// A conexão escolhida, só o que a tela mostra: nunca a credencial. `providerName` vem do registro.
export const projectConnectionRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string(),
  providerName: z.string(),
});

// Resposta de `GET` e `PUT /projects/:project/connections`.
export const projectConnectionsSchema = z.object({
  code: projectConnectionRefSchema.nullable(),
  tracker: projectConnectionRefSchema.nullable(),
});

export type ProjectConnectionsInput = z.infer<typeof projectConnectionsInputSchema>;
export type ProjectConnectionRef = z.infer<typeof projectConnectionRefSchema>;
export type ProjectConnections = z.infer<typeof projectConnectionsSchema>;
