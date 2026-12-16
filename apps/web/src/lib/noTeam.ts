import type { Me } from '@env/shared';

/**
 * O `/me` provisório de quem acabou de ficar sem equipe (saiu, foi removida): `canCreateTeam`
 * falso fecha a opção de criar até saber, e sem convites nem pedido. O `/me` continua sendo a
 * palavra final, quando responder.
 */
export function justLeft(email: string): Extract<Me, { state: 'no_team' }> {
  return { state: 'no_team', email, canCreateTeam: false, inviteCount: 0, joinRequest: null };
}
