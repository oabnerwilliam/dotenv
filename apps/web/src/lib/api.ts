import { apiErrorSchema, type ErrorCode } from '@env/shared';
import type { ZodType } from 'zod';
import { env } from './env';
import { endLocalSession, supabase } from './supabase';
import { isSigningOut } from './useSigningOut';

export class ApiError extends Error {
  constructor(
    /** Status HTTP; 0 quando a API nem chegou a responder. */
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** A API respondeu que o recurso pedido não existe. */
export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

const UNEXPECTED_RESPONSE = 'A API respondeu de um jeito inesperado.';

/** Não responde: só termina se quem pediu cancelar. */
function untilAborted(signal?: AbortSignal | null): Promise<never> {
  return new Promise((_, reject) => {
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

export async function apiFetch<T>(
  path: string,
  schema: ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  // O `getSession` renova o token quando ele está para vencer.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  // Na saída, a sessão some antes de a tela mudar (sem rede, a renovação ainda segura a resposta
  // por cerca de 30 s). Um pedido sem token só voltaria como erro numa tela que está indo embora.
  if (!token && isSigningOut()) return untilAborted(init?.signal);
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${env.VITE_API_URL}${path}`, { ...init, headers });
  } catch (error) {
    // Cancelamento foi pedido por quem chamou: não é falha de rede.
    if (init?.signal?.aborted) throw error;
    throw new ApiError(0, 'INTERNAL', 'Não foi possível conectar à API.');
  }

  // Corpo que não é JSON vira `undefined`, que nenhum schema abaixo aceita.
  const body: unknown = await response.json().catch(() => undefined);

  // A API recusou o token: a sessão não vale mais, e o guard de rota leva ao login. Sem token
  // enviado não há o que encerrar (a renovação pode só ter falhado por falta de rede).
  if (response.status === 401 && token) await endLocalSession();

  if (!response.ok) {
    const failure = apiErrorSchema.safeParse(body);
    if (failure.success) {
      const { code, message, fields } = failure.data;
      throw new ApiError(response.status, code, message, fields);
    }
    throw new ApiError(response.status, 'INTERNAL', UNEXPECTED_RESPONSE);
  }

  const success = schema.safeParse(body);
  if (!success.success) {
    throw new ApiError(response.status, 'INTERNAL', UNEXPECTED_RESPONSE);
  }
  return success.data;
}
