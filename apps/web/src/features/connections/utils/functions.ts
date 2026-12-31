import type { ConnectionView } from '@env/shared';
import { ApiError } from '../../../lib/api';

/** 404 (outra pessoa removeu) ou 409 (nome repetido): a lista da tela está velha. */
export const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

export const byName = (a: ConnectionView, b: ConnectionView) =>
  a.name.localeCompare(b.name, 'pt-BR');

/** A dica do campo do token; `tokenHint` é o que a plataforma escolhida diz sobre o dela. */
export const tokenFieldHint = (editing: boolean, tokenHint: string | null) => {
  const own = editing
    ? 'Deixe em branco para manter o token salvo.'
    : 'O token fica cifrado e nunca é mostrado depois. Use um com permissão somente de leitura, quando a plataforma permitir.';
  return tokenHint ? `${own} ${tokenHint}` : own;
};
