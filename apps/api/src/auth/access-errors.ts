import { AppError } from '../common/app-error';

// Recusas por vínculo e papel, usadas pelo `TeamGuard` e por quem confere de novo dentro de uma
// transação.
export function notInTeam(): AppError {
  return new AppError('NOT_INVITED', 'Você não faz parte de uma equipe.');
}

export function adminsOnly(): AppError {
  return new AppError('FORBIDDEN', 'Só admins podem fazer isso.');
}
