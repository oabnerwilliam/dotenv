import type { Role } from '@env/shared';

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', member: 'Membro' };

/** As opções do `Select` "Papel", na ordem do design. */
export const ROLE_OPTIONS = (['member', 'admin'] as const).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

/** São dois papéis: mudar é trocar para o outro. */
export const nextRole = (role: Role): Role => (role === 'admin' ? 'member' : 'admin');

/** O texto da ação que muda o papel de quem tem `role`. */
export const roleActionLabel = (role: Role) =>
  role === 'admin' ? 'Tornar membro' : 'Tornar admin';
