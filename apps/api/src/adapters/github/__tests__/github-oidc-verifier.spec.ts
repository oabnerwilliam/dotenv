import {
  base64url,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  type JWTVerifyGetKey,
  SignJWT,
  type CryptoKey,
} from 'jose';
import { GitHubOidcVerifier } from '../github-oidc-verifier';

const ISSUER = 'https://token.actions.githubusercontent.com';
const AUDIENCE = 'https://env.acme.example';
const KEY_ID = 'chave-do-github-de-teste';

// Faz o papel do GitHub: um par de chaves RS256 com a pública publicada como JWKS.
async function setup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({
    keys: [{ ...(await exportJWK(publicKey)), kid: KEY_ID, alg: 'RS256', use: 'sig' }],
  });

  async function sign(claims: JWTPayload = {}, key: CryptoKey = privateKey, alg = 'RS256') {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({
      iss: ISSUER,
      aud: AUDIENCE,
      sub: 'repo:acme/atlas-api:ref:refs/heads/main',
      iat: now,
      exp: now + 600,
      repository: 'acme/atlas-api',
      repository_id: '1296269',
      repository_owner_id: '583231',
      ...claims,
    })
      .setProtectedHeader({ alg, kid: KEY_ID })
      .sign(key);
  }

  return { keys, sign, strangerKey: other.privateKey, verifier: new GitHubOidcVerifier(keys) };
}

describe('GitHubOidcVerifier', () => {
  describe('verify', () => {
    it('um JWT válido devolve a identidade do repositório', async () => {
      const { verifier, sign } = await setup();

      await expect(verifier.verify(await sign(), AUDIENCE)).resolves.toEqual({
        provider: 'github',
        repositoryId: '1296269',
        ownerId: '583231',
        repository: 'acme/atlas-api',
      });
    });

    it('aceita os números como inteiros, convertidos em texto', async () => {
      const { verifier, sign } = await setup();
      const jwt = await sign({ repository_id: 1296269, repository_owner_id: 583231 });

      await expect(verifier.verify(jwt, AUDIENCE)).resolves.toMatchObject({
        repositoryId: '1296269',
        ownerId: '583231',
      });
    });

    it('o emissor é o do GitHub', async () => {
      const { verifier } = await setup();

      expect(verifier.issuer).toBe(ISSUER);
    });

    it.each([
      ['emissor errado', { iss: 'https://outro.example' }],
      ['audiência de outro serviço', { aud: 'https://outro-env.example' }],
      ['expirado', { exp: Math.floor(Date.now() / 1000) - 3600 }],
      ['sem validade', { exp: undefined }],
      ['sem repository_id', { repository_id: undefined }],
      ['repository_id que não é número', { repository_id: 'abc' }],
      ['repository_id negativo', { repository_id: '-1' }],
      ['repository_id decimal', { repository_id: '1.5' }],
      ['sem repository_owner_id', { repository_owner_id: undefined }],
      ['sem repository', { repository: undefined }],
      ['repository que não é texto', { repository: 42 }],
    ])('devolve nulo: %s', async (_name, claims) => {
      const { verifier, sign } = await setup();

      await expect(verifier.verify(await sign(claims), AUDIENCE)).resolves.toBeNull();
    });

    it('devolve nulo para um JWT assinado por outra chave', async () => {
      const { verifier, sign, strangerKey } = await setup();

      await expect(verifier.verify(await sign({}, strangerKey), AUDIENCE)).resolves.toBeNull();
    });

    it('devolve nulo para alg none e para HS256', async () => {
      const { verifier } = await setup();
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: ISSUER,
        aud: AUDIENCE,
        sub: 's',
        exp: now + 600,
        repository: 'acme/atlas-api',
        repository_id: '1',
        repository_owner_id: '2',
      };
      const none = `${base64url.encode(JSON.stringify({ alg: 'none', kid: KEY_ID }))}.${base64url.encode(JSON.stringify(claims))}.`;
      const hs256 = await new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256', kid: KEY_ID })
        .sign(new TextEncoder().encode('segredo-de-teste-com-32-bytes-ou-mais!!'));

      await expect(verifier.verify(none, AUDIENCE)).resolves.toBeNull();
      await expect(verifier.verify(hs256, AUDIENCE)).resolves.toBeNull();
    });

    it('devolve nulo para lixo que nem é um JWT', async () => {
      const { verifier } = await setup();

      for (const junk of ['', 'abc', 'a.b.c', 'a.b', '....']) {
        await expect(verifier.verify(junk, AUDIENCE)).resolves.toBeNull();
      }
    });

    it('as chaves fora do ar propagam o erro (vira 500, não 401)', async () => {
      const { sign } = await setup();
      const down: JWTVerifyGetKey = async () => {
        throw new Error('rede fora do ar');
      };
      const verifier = new GitHubOidcVerifier(down);

      await expect(verifier.verify(await sign(), AUDIENCE)).rejects.toThrow('rede fora do ar');
    });
  });

  describe('parseRepository', () => {
    const verifier = new GitHubOidcVerifier(async () => {
      throw new Error('não deveria buscar chaves');
    });

    it('guarda o nome como digitado e a chave em minúsculas', () => {
      expect(verifier.parseRepository('Acme/Atlas-API')).toEqual({
        name: 'Acme/Atlas-API',
        key: 'acme/atlas-api',
      });
    });

    it('aceita ponto, hífen e sublinhado no nome do repositório', () => {
      expect(verifier.parseRepository('acme/atlas_api.v2-x')?.key).toBe('acme/atlas_api.v2-x');
    });

    it.each(['a', 'acme/', '/atlas', 'a/b/c', '../x', 'a/..', 'a/.', 'a b/c', 'a/b c', 'a@b/c', '-a/b', ''])(
      'recusa %j',
      (input) => {
        expect(verifier.parseRepository(input)).toBeNull();
      },
    );

    it('recusa um dono ou repositório grande demais', () => {
      expect(verifier.parseRepository(`${'a'.repeat(40)}/x`)).toBeNull();
      expect(verifier.parseRepository(`a/${'x'.repeat(101)}`)).toBeNull();
    });
  });
});
