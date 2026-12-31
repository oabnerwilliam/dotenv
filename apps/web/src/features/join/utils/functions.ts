import { ApiError } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';

/** "1 pedido esperando" ou "N pedidos esperando", para quem não vê o selo. */
export const requestsLabel = (count: number) =>
  count === 1 ? '1 pedido esperando' : `${count} pedidos esperando`;

/**
 * O que estava na tela ficou velho: o alvo sumiu (404, `STATE_CHANGED`) ou o estado da pessoa não
 * bate mais (409: já tem pedido, já tem equipe). Repetir não adianta; ler de novo, sim.
 */
export const isStale = (error: unknown) =>
  isGone(error) || (error instanceof ApiError && error.status === 409);
