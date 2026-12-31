import type { Member } from '@env/shared';

/** "1 pessoa", "3 pessoas": o número com a palavra no singular ou no plural. */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const countAdmins = (members: Member[]) =>
  members.filter(({ role }) => role === 'admin').length;
