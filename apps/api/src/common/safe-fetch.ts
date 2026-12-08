// A única porta para chamadas a plataformas externas (spec da fase 2, §11). Só `https`; resolve o
// nome, confere cada IP (loopback, metadados de nuvem e faixas reservadas nunca passam; privadas só
// com opt-in da instalação) e conecta no próprio IP conferido, então uma troca de DNS depois da
// conferência não vence a proteção. Não segue redirecionamentos. Tem tempo limite e tamanho máximo.
// Nenhuma mensagem de erro traz o endereço, o cabeçalho nem o token.
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { defaultResolver, isForbiddenAddress, type Resolver } from '../connections/base-url';

export type SafeFetchErrorCode =
  'insecure' | 'forbidden_address' | 'redirect' | 'timeout' | 'too_large' | 'network';

const MESSAGES: Record<SafeFetchErrorCode, string> = {
  insecure: 'Endereço inválido: só https, sem usuário e senha.',
  forbidden_address: 'O endereço não aponta para um servidor público.',
  redirect: 'A plataforma respondeu com um redirecionamento.',
  timeout: 'A plataforma demorou demais para responder.',
  too_large: 'A resposta da plataforma é grande demais.',
  network: 'Não foi possível falar com a plataforma.',
};

export class SafeFetchError extends Error {
  constructor(readonly code: SafeFetchErrorCode) {
    super(MESSAGES[code]);
    this.name = 'SafeFetchError';
  }
}

export interface SafeRequest {
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Cancela a chamada em andamento; sai como `timeout` (hoje só o prazo da leitura cancela). */
  signal?: AbortSignal;
}

export interface SafeResponse {
  status: number;
  /** Nomes em minúsculas. */
  headers: Record<string, string | undefined>;
  body: string;
}

export type SafeFetch = (url: string, init?: SafeRequest) => Promise<SafeResponse>;

/** O que o transporte recebe: o destino já conferido. */
export interface TransportTarget {
  url: URL;
  /** O IP conferido, no qual a conexão é aberta. */
  address: string;
  method: 'GET';
  headers: Record<string, string>;
  timeoutMs: number;
  maxBytes: number;
  signal?: AbortSignal;
}
export type Transport = (target: TransportTarget) => Promise<SafeResponse>;

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;

// Abre a conexão no IP conferido, mas com o nome do endereço no certificado (SNI) e no `Host`.
// `request` é trocável só para o teste abrir um servidor local sem certificado.
export const createTransport =
  (request: typeof httpsRequest = httpsRequest): Transport =>
  ({ url, address, method, headers, timeoutMs, maxBytes, signal }) =>
    new Promise((resolve, reject) => {
      const host = url.hostname.replace(/^\[|\]$/g, '');
      let settled = false;
      const finish = (action: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(deadline);
        signal?.removeEventListener('abort', onAbort);
        action();
      };
      const req = request(
        {
          host: address,
          port: url.port || 443,
          path: url.pathname + url.search,
          method,
          headers: { ...headers, Host: url.host },
          servername: isIP(host) ? undefined : host,
        },
        (res) => {
          const chunks: Buffer[] = [];
          let size = 0;
          res.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > maxBytes) {
              req.destroy();
              finish(() => reject(new SafeFetchError('too_large')));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () =>
            finish(() =>
              resolve({
                status: res.statusCode ?? 0,
                headers: Object.fromEntries(
                  Object.entries(res.headers).map(([name, value]) => [
                    name,
                    Array.isArray(value) ? value.join(', ') : value,
                  ]),
                ),
                body: Buffer.concat(chunks).toString('utf8'),
              }),
            ),
          );
          res.on('error', () => finish(() => reject(new SafeFetchError('network'))));
        },
      );
      // Prazo total (conexão, envio e resposta), não só de inatividade.
      const deadline = setTimeout(() => {
        req.destroy();
        finish(() => reject(new SafeFetchError('timeout')));
      }, timeoutMs);
      const onAbort = () => {
        req.destroy();
        finish(() => reject(new SafeFetchError('timeout')));
      };
      if (signal?.aborted) onAbort();
      else signal?.addEventListener('abort', onAbort, { once: true });
      req.on('error', () => finish(() => reject(new SafeFetchError('network'))));
      req.end();
    });

const httpsTransport = createTransport();

export interface SafeFetchOptions {
  allowPrivate: boolean;
  resolve?: Resolver;
  /** Trocável nos testes: nada de rede de verdade. */
  transport?: Transport;
  /** Trocável nos testes: o relógio do prazo total, em milissegundos. */
  now?: () => number;
}

export function createSafeFetch(options: SafeFetchOptions): SafeFetch {
  const resolve = options.resolve ?? defaultResolver;
  const transport = options.transport ?? httpsTransport;
  const now = options.now ?? Date.now;

  return async (raw, init = {}) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new SafeFetchError('insecure');
    }
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new SafeFetchError('insecure');
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.localhost')) {
      throw new SafeFetchError('forbidden_address');
    }

    let addresses: string[];
    if (isIP(host)) {
      addresses = [host];
    } else {
      try {
        addresses = await resolve(host);
      } catch {
        throw new SafeFetchError('network');
      }
    }
    if (addresses.length === 0) throw new SafeFetchError('network');
    // Um único IP proibido basta: o nome poderia ser servido por qualquer um deles.
    if (addresses.some((ip) => isForbiddenAddress(ip, options.allowPrivate))) {
      throw new SafeFetchError('forbidden_address');
    }

    // Todos os IPs já foram conferidos. Se um não conecta (por exemplo, IPv6 sem rota no servidor),
    // tenta o próximo, dentro do mesmo prazo total.
    const deadline = now() + (init.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    let response: SafeResponse | undefined;
    let failure = new SafeFetchError('network');
    for (const address of addresses) {
      const remaining = deadline - now();
      if (init.signal?.aborted || remaining <= 0) {
        failure = new SafeFetchError('timeout');
        break;
      }
      try {
        response = await transport({
          url,
          address,
          method: 'GET',
          headers: init.headers ?? {},
          timeoutMs: remaining,
          maxBytes: MAX_BYTES,
          signal: init.signal,
        });
        break;
      } catch (error) {
        // Só o tipo do erro segue adiante: a mensagem original poderia citar o endereço ou o token.
        failure = error instanceof SafeFetchError ? error : new SafeFetchError('network');
        if (failure.code !== 'network') break;
      }
    }
    if (!response) throw failure;
    if (response.status >= 300 && response.status < 400) throw new SafeFetchError('redirect');
    return response;
  };
}
