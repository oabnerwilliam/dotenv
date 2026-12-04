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

const LOOKUP_TIMEOUT_MS = 5_000;

// Com tempo limite: um nome que não responde não pode segurar a requisição.
export const defaultResolver: Resolver = async (host) => {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado.')), LOOKUP_TIMEOUT_MS);
  });
  const entries = await Promise.race([lookup(host, { all: true, verbatim: true }), limit]).finally(
    () => clearTimeout(timer),
  );
  return entries.map((entry) => entry.address);
};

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
    if (a === 100 && b === 100 && v4(ip)[2] === 100 && v4(ip)[3] === 200) return true; // metadados (Alibaba)
    const [, , c] = v4(ip) as [number, number, number];
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24 e 192.0.2.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (testes de rede)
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
    const embedded = (hi: number, lo: number) =>
      isForbiddenAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`, allowPrivate);
    // ::/96 (IPv4 compatível, inclui :: e ::1): vale a regra do IPv4 embutido.
    if (g.slice(0, 6).every((x) => x === 0)) return embedded(g[6]!, g[7]!);
    // NAT64 (64:ff9b::/96) e 6to4 (2002::/16) levam um IPv4 dentro do endereço.
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
      return embedded(g[6]!, g[7]!);
    }
    if (g[0] === 0x2002) return embedded(g[1]!, g[2]!);
    // ::ffff:a.b.c.d (IPv4 mapeado): vale a regra do IPv4.
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      return isForbiddenAddress(
        `${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`,
        allowPrivate,
      );
    }
    if ((g[0]! & 0xffc0) === 0xfe80 || (g[0]! & 0xffc0) === 0xfec0) return true; // link-local e site-local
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
