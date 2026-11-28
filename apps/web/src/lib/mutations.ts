// O que as telas que gravam têm em comum.
import { ApiError } from './api';

const NO_RESPONSE = new ApiError(0, 'INTERNAL', 'Confira sua conexão e tente de novo.');

/** O erro como a tela o mostra: sem resposta, o texto é o do design. */
export function displayError<T>(error: T): T | ApiError {
  return error instanceof ApiError && error.status === 0 ? NO_RESPONSE : error;
}

/** Opções do `fetch` para um envio com corpo em JSON. */
export const withBody = (method: string, body: object): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
