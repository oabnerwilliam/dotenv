import { AppError } from '../common/app-error';

// A mesma resposta para projeto inexistente, arquivado ou de outra equipe.
export function projectNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Projeto não encontrado.');
}
