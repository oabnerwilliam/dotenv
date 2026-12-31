import type { Role } from '@env/shared';

/** São dois papéis: mudar é trocar para o outro. */
export const nextRole = (role: Role): Role => (role === 'admin' ? 'member' : 'admin');

/** O texto da ação que muda o papel de quem tem `role`. */
export const roleActionLabel = (role: Role) =>
  role === 'admin' ? 'Tornar membro' : 'Tornar admin';
