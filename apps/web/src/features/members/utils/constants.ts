import type { Role } from '@env/shared';

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', member: 'Membro' };

/** As opções do `Select` "Papel", na ordem do design. */
export const ROLE_OPTIONS = (['member', 'admin'] as const).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

export const NO_EMAIL_NOTICE = 'Nenhum e-mail é enviado; avise a pessoa.';

/** Larguras das duas barras de cada linha, imitando nome e e-mail. */
export const MEMBER_ROWS = [
  ['w-[40%]', 'w-[60%]'],
  ['w-[50%]', 'w-[70%]'],
  ['w-[45%]', 'w-[55%]'],
] as const;

export const INVITE_ROWS = [['w-[55%]', 'w-[40%]']] as const;
