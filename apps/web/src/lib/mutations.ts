// O que as telas que gravam têm em comum.
import { ApiError, WRITE_TIMEOUT_MESSAGE } from './api';

const NO_RESPONSE = new ApiError(0, 'INTERNAL', 'Confira sua conexão e tente de novo.');

/** O erro como a tela o mostra: sem resposta, o texto é o do design. */
export function displayError<T>(error: T): T | ApiError {
  if (!(error instanceof ApiError) || error.status !== 0) return error;
  // O envio que estourou o prazo já traz o texto dele: pode ter sido gravado.
  return error.message === WRITE_TIMEOUT_MESSAGE ? error : NO_RESPONSE;
}

/** 404 ou `STATE_CHANGED`: o alvo mudou por fora, e repetir o pedido não adianta. */
export const isGone = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.code === 'STATE_CHANGED');

/** Opções do `fetch` para um envio com corpo em JSON. */
export const withBody = (method: string, body: object): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Outra pessoa gravou antes: o formulário foi aberto numa versão que já não é a atual. */
export const isVersionConflict = (error: unknown) =>
  error instanceof ApiError && error.code === 'VERSION_CONFLICT';
