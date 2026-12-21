// Token de ingestão: a chave com que o pipeline de um projeto avisa os deploys. O valor é
// mostrado uma vez e nunca guardado; o banco tem só o SHA-256 dele. Hash rápido basta: o token
// tem 256 bits aleatórios, não é uma senha escolhida por gente que se possa adivinhar.
import { createHash, randomBytes } from 'node:crypto';
import { INGEST_TOKEN_PATTERN, INGEST_TOKEN_PREFIX } from '@env/shared';

// O prefixo e mais 4 caracteres: o bastante para o admin reconhecer o token, pouco para ajudar
// quem o quisesse adivinhar.
const SHOWN_PREFIX = INGEST_TOKEN_PREFIX.length + 4;

export function hashIngestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateIngestToken(): { token: string; hash: string; prefix: string } {
  // 32 bytes em base64url dão 43 caracteres, sem preenchimento.
  const token = INGEST_TOKEN_PREFIX + randomBytes(32).toString('base64url');
  return { token, hash: hashIngestToken(token), prefix: token.slice(0, SHOWN_PREFIX) };
}

const BEARER = /^Bearer (\S+)$/i;

// O token do cabeçalho `Authorization`, ou nulo se faltar ou não tiver o formato certo (assim
// uma chave de outro tipo nem chega ao banco).
export function readBearerToken(header: string | undefined): string | null {
  const token = BEARER.exec(header ?? '')?.[1];
  return token && INGEST_TOKEN_PATTERN.test(token) ? token : null;
}

// Mais que isso num cabeçalho não é credencial: recusado antes de qualquer cálculo.
const AUTHORIZATION_MAX = 4096;
const BEARER_JWT = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i;

// O que o cabeçalho `Authorization` traz: o token do projeto (`envp_…`) ou o JWT da identidade
// do job (três partes em base64url). A forma do valor basta para distinguir: um JWT tem pontos, o
// token não.
export type IngestCredential = { kind: 'token'; value: string } | { kind: 'jwt'; value: string };

export function readCredential(header: string | undefined): IngestCredential | null {
  if (!header || header.length > AUTHORIZATION_MAX) return null;
  const token = readBearerToken(header);
  if (token) return { kind: 'token', value: token };
  const jwt = BEARER_JWT.exec(header)?.[1];
  return jwt ? { kind: 'jwt', value: jwt } : null;
}
