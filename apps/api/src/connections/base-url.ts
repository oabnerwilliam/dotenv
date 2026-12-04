// Proteção contra SSRF no endereço base de plataformas self-hosted: só `https`, sem usuário nem
// senha, e o nome é resolvido para conferir cada IP. Loopback, link-local (inclui os metadados de
// nuvem) e faixas reservadas nunca passam; faixas privadas só com opt-in da instalação.
//
// Atenção: isto vale no cadastro. Quem faz chamadas à plataforma (histórias 04 e 05) precisa
// reconferir o IP em cada chamada, senão uma troca de DNS depois do cadastro vence a proteção.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { AppError } from '../common/app-error';

export type Resolver = (host: string) => Promise<string[]>;

export interface BaseUrlOptions {
  allowPrivate: boolean;
  resolve?: Resolver;
}

const FORBIDDEN = 'O endereço precisa apontar para um servidor público.';

export const defaultResolver: Resolver = async (host) =>
  (await lookup(host, { all: true, verbatim: true })).map((entry) => entry.address);

function v4(ip: string): number[] {
  return ip.split('.').map(Number);
}

// Expande um IPv6 em oito grupos de 16 bits.
function v6Groups(ip: string): number[] | null {
  let text = ip.toLowerCase();
  const tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const [a, b, c, d] = v4(tail[1]!) as [number, number, number, number];
    text =
      text.slice(0, -tail[1]!.length) +
      ((a << 8) | b).toString(16) +
      ':' +
      ((c << 8) | d).toString(16);
  }
  const [head = '', rest, ...extra] = text.split('::');
  if (extra.length > 0) return null;
  const left = head ? head.split(':') : [];
  const right = rest === undefined ? [] : rest ? rest.split(':') : [];
  const fill = rest === undefined ? 0 : 8 - left.length - right.length;
  if (fill < 0 || (rest === undefined && left.length !== 8)) return null;
  const groups = [...left, ...Array<string>(fill).fill('0'), ...right].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g)) ? groups : null;
}

export function isForbiddenAddress(ip: string, allowPrivate: boolean): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = v4(ip) as [number, number, number, number];
    if (a === 0 || a === 127 || a >= 224) return true; // 0/8, loopback, multicast e reservado
    if (a === 169 && b === 254) return true; // link-local e metadados de nuvem
    const privado =
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127);
    return privado && !allowPrivate;
  }
  if (version === 6) {
    const g = v6Groups(ip);
    if (!g) return true;
    if (g.every((x) => x === 0) || (g.slice(0, 7).every((x) => x === 0) && g[7] === 1)) return true;
    // ::ffff:a.b.c.d (IPv4 mapeado): vale a regra do IPv4.
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      return isForbiddenAddress(
        `${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`,
        allowPrivate,
      );
    }
    if ((g[0]! & 0xffc0) === 0xfe80) return true; // link-local
    if (g[0] === 0xfd00 && g[1] === 0x0ec2) return true; // metadados de nuvem
    if ((g[0]! & 0xff00) === 0xff00) return true; // multicast
    return (g[0]! & 0xfe00) === 0xfc00 && !allowPrivate; // fc00::/7, privado
  }
  return true;
}

function invalid(message: string): AppError {
  return new AppError('VALIDATION', message, { baseUrl: message });
}

export async function assertSafeBaseUrl(raw: string, options: BaseUrlOptions): Promise<void> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw invalid('Informe um endereço válido, como https://git.acme.example.');
  }
  if (url.protocol !== 'https:') throw invalid('O endereço base precisa usar https.');
  if (url.username || url.password)
    throw invalid('O endereço base não pode ter usuário nem senha.');

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) throw invalid(FORBIDDEN);

  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await (options.resolve ?? defaultResolver)(host);
    } catch {
      throw invalid('Não foi possível encontrar este endereço.');
    }
  }
  if (addresses.length === 0) throw invalid('Não foi possível encontrar este endereço.');
  // Um único IP proibido basta: o nome poderia ser servido por qualquer um deles.
  if (addresses.some((ip) => isForbiddenAddress(ip, options.allowPrivate)))
    throw invalid(FORBIDDEN);
}
