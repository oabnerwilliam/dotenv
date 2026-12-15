import { z } from 'zod';
import { normalizeEmail, roleSchema } from './auth';

// Tamanho máximo de um endereço de e-mail.
const EMAIL_MAX = 254;

const EMAIL_REQUIRED = 'Informe o e-mail.';

// Primeiro normaliza, depois valida: `"  Ana@Acme.Example "` é um e-mail válido. As validações
// vêm em etapas (`pipe`) para cada valor errado ter uma mensagem só.
const inviteEmailSchema = z
  .string({ error: EMAIL_REQUIRED })
  .transform(normalizeEmail)
  .pipe(
    z
      .string()
      .min(1, EMAIL_REQUIRED)
      .max(EMAIL_MAX, `O e-mail pode ter no máximo ${EMAIL_MAX} caracteres.`),
  )
  .pipe(z.email('Informe um e-mail válido.'));

// Os mesmos papéis do `roleSchema`, com a mensagem de quem preenche um formulário.
const chosenRoleSchema = z.enum(roleSchema.options, { error: 'Escolha o papel.' });

// Corpo de `POST /invites`.
export const inviteSchema = z.object({ email: inviteEmailSchema, role: chosenRoleSchema });

// Corpo de `PATCH /members/:id`.
export const updateMemberSchema = z.object({ role: chosenRoleSchema });

// Corpo de `POST /join-requests/:id/approve`: o admin escolhe o papel de quem entra.
export const approveJoinRequestSchema = z.object({ role: chosenRoleSchema });

// Um convite como a pessoa convidada o vê (`GET /me/invites`). Os nomes de equipe não são únicos
// e qualquer admin convida qualquer e-mail: por isso o convite mostra o endereço e quem convidou.
export const receivedInviteSchema = z.object({
  id: z.string(),
  team: z.object({ name: z.string(), slug: z.string() }),
  invitedBy: z.object({ name: z.string(), email: z.string() }),
  role: roleSchema,
  createdAt: z.iso.datetime(),
});

export const receivedInvitesSchema = z.array(receivedInviteSchema);

// Um membro como a API o devolve. O `id` é o do vínculo com a equipe, não o da pessoa.
// Campos que não estão aqui são descartados.
export const memberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
});

export const pendingInviteSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: roleSchema,
  createdAt: z.iso.datetime(),
});

// Resposta de `GET /members`.
export const membersSchema = z.object({
  members: z.array(memberSchema),
  invites: z.array(pendingInviteSchema),
});

export type InviteInput = z.infer<typeof inviteSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type ApproveJoinRequestInput = z.infer<typeof approveJoinRequestSchema>;
export type ReceivedInvite = z.infer<typeof receivedInviteSchema>;
export type Member = z.infer<typeof memberSchema>;
export type PendingInvite = z.infer<typeof pendingInviteSchema>;
export type Members = z.infer<typeof membersSchema>;
