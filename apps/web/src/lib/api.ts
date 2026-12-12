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
    /** O prazo do pedido acabou antes da resposta. */
    readonly timedOut = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** A API respondeu que o recurso pedido não existe. */
export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

const UNEXPECTED_RESPONSE = 'A API respondeu de um jeito inesperado.';
const UNREACHABLE = 'Não foi possível conectar à API.';

/** Um envio sem resposta pode ter sido gravado: o texto não convida a repetir às cegas. */
export const WRITE_TIMEOUT_MESSAGE =
  'A resposta demorou demais. Atualize a tela antes de tentar de novo: a alteração pode ter sido feita.';

/** Quanto se espera a API antes de desistir. */
export const REQUEST_TIMEOUT_MS = 30_000;
/** Para o "Atualizar agora": o servidor lê a plataforma por até 90 s antes de responder. */
export const SLOW_REQUEST_TIMEOUT_MS = 100_000;

/** Não responde: só termina se quem pediu cancelar. */
function untilAborted(signal?: AbortSignal | null): Promise<never> {
  return new Promise((_, reject) => {
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

/**
 * A sessão, com o mesmo prazo do pedido: com o token vencido, o `getSession` vai ao Auth renovar, e
 * um Auth que não responde seguraria a tela antes de o pedido sair.
 */
async function readSession(timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([supabase.auth.getSession(), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `fetch` com prazo, que cobre também a leitura do corpo. O cancelamento de quem chamou continua
 * saindo como cancelamento. Sem `AbortSignal.any`, que o Safari só tem a partir do 17.4.
 */
async function fetchWithDeadline(url: string, init: RequestInit, timeoutMs: number) {
  const { signal: caller } = init;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const cancel = () => controller.abort(caller?.reason);
  if (caller?.aborted) cancel();
  else caller?.addEventListener('abort', cancel, { once: true });

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // Corpo que não é JSON vira `undefined`, que nenhum schema aceita.
    const body: unknown = await Promise.race([
      response.json().catch(() => undefined),
      untilAborted(controller.signal),
    ]);
    return { response, body };
  } catch (error) {
    // Cancelamento foi pedido por quem chamou: não é falha de rede.
    if (caller?.aborted) throw error;
    const write = !['GET', 'HEAD'].includes((init.method ?? 'GET').toUpperCase());
    const message = timedOut && write ? WRITE_TIMEOUT_MESSAGE : UNREACHABLE;
    throw new ApiError(0, 'INTERNAL', message, undefined, timedOut);
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', cancel);
  }
}

export async function apiFetch<T>(
  path: string,
  schema: ZodType<T>,
  { timeoutMs = REQUEST_TIMEOUT_MS, ...init }: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  // O `getSession` renova o token quando ele está para vencer.
  const session = await readSession(timeoutMs);
  const token = session?.data.session?.access_token;
  // Na saída, a sessão some antes de a tela mudar (sem rede, a renovação ainda segura a resposta
  // por cerca de 30 s). Um pedido sem token só voltaria como erro numa tela que está indo embora.
  if (!token && isSigningOut()) return untilAborted(init.signal);
  // Nada saiu daqui: o texto é o de sem conexão, mesmo num envio.
  if (!session) throw new ApiError(0, 'INTERNAL', UNREACHABLE, undefined, true);
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const { response, body } = await fetchWithDeadline(
    `${env.VITE_API_URL}${path}`,
    { ...init, headers },
    timeoutMs,
  );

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
