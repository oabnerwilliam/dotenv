// Verifica a identidade que o GitHub Actions assina para cada job (OIDC): um JWT que diz de qual
// repositório o job vem. Só este adaptador conhece o emissor, o endereço das chaves e os nomes dos
// claims do GitHub; o núcleo vê só a porta `PipelineIdentityVerifier`.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { isBadTokenError } from '../../common/jwt-errors';
import type { PipelineIdentity, PipelineIdentityVerifier } from '../types';

const ISSUER = 'https://token.actions.githubusercontent.com';
const KEYS_URL = new URL(`${ISSUER}/.well-known/jwks`);

// Os números do GitHub: inteiros positivos, sem sinal nem decimais.
const NUMERIC_ID = /^[0-9]{1,20}$/;
// `dono/nome`. O dono (usuário ou organização) tem letras, números e hífen; o repositório também
// aceita ponto e sublinhado, e `.` e `..` sozinhos não valem.
const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

export class GitHubOidcVerifier implements PipelineIdentityVerifier {
  readonly issuer = ISSUER;

  // As chaves públicas vêm do endereço fixo do GitHub (nada que o usuário informe), guardadas em
  // cache pelo `jose`, que só busca de novo a cada 30 s no máximo: um `kid` inventado em rajada não
  // vira rajada de chamadas ao GitHub. Os testes passam as próprias chaves.
  constructor(private readonly keys: JWTVerifyGetKey = createRemoteJWKSet(KEYS_URL)) {}

  async verify(jwt: string, audience: string): Promise<PipelineIdentity | null> {
    let payload;
    try {
      ({ payload } = await jwtVerify(jwt, this.keys, {
        issuer: ISSUER,
        audience,
        // Só assinatura de chave pública: recusa `none` e HMAC.
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'sub'],
        clockTolerance: 30,
      }));
    } catch (error) {
      if (isBadTokenError(error)) return null;
      throw error;
    }

    const repositoryId = numericId(payload.repository_id);
    const ownerId = numericId(payload.repository_owner_id);
    const { repository } = payload;
    if (!repositoryId || !ownerId || typeof repository !== 'string' || !repository) return null;
    return { provider: 'github', repositoryId, ownerId, repository };
  }

  parseRepository(input: string): { name: string; key: string } | null {
    const parts = input.split('/');
    const [owner, name] = parts;
    if (parts.length !== 2 || !owner || !name) return null;
    if (!OWNER.test(owner) || !NAME.test(name) || name === '.' || name === '..') return null;
    const full = `${owner}/${name}`;
    return { name: full, key: full.toLowerCase() };
  }
}

// O GitHub manda os números como texto; aceita também inteiro.
function numericId(value: unknown): string | null {
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof text === 'string' && NUMERIC_ID.test(text) ? text : null;
}
