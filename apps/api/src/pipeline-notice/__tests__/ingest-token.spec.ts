import { INGEST_TOKEN_PATTERN } from '@env/shared';
import {
  generateIngestToken,
  hashIngestToken,
  readBearerToken,
  readCredential,
} from '../ingest-token';

describe('token de ingestão', () => {
  it('gera um token no formato combinado, com hash e prefixo', () => {
    const { token, hash, prefix } = generateIngestToken();
    expect(token).toMatch(INGEST_TOKEN_PATTERN);
    expect(hash).toBe(hashIngestToken(token));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    // O prefixo ajuda a reconhecer o token, mas é só o começo dele.
    expect(prefix).toBe(token.slice(0, 9));
    expect(token.startsWith(prefix)).toBe(true);
  });

  it('nunca repete e o hash não contém o token', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateIngestToken().token));
    expect(tokens.size).toBe(50);
    const { token, hash } = generateIngestToken();
    expect(hash).not.toContain(token.slice(5));
  });

  it('o hash é estável e depende de cada caractere', () => {
    expect(hashIngestToken('a')).toBe(hashIngestToken('a'));
    expect(hashIngestToken('a')).not.toBe(hashIngestToken('b'));
  });
});

describe('ler o token do cabeçalho', () => {
  const { token } = generateIngestToken();

  it('aceita "Bearer" em qualquer caixa', () => {
    expect(readBearerToken(`Bearer ${token}`)).toBe(token);
    expect(readBearerToken(`bearer ${token}`)).toBe(token);
  });

  it.each([
    undefined,
    '',
    token,
    `Basic ${token}`,
    `Bearer  ${token}`,
    `Bearer ${token} extra`,
    `Bearer ${token}x`,
    'Bearer envp_curto',
    'Bearer sb_secret_qualquercoisa',
  ])('recusa %s', (header) => {
    expect(readBearerToken(header)).toBeNull();
  });
});

describe('ler a credencial do cabeçalho', () => {
  const { token } = generateIngestToken();
  const jwt = 'eyJhbGciOiJSUzI1NiJ9.eyJpc3MiOiJhIn0.c2lnbmF0dXJh';

  it('separa o token do projeto do JWT', () => {
    expect(readCredential(`Bearer ${token}`)).toEqual({ kind: 'token', value: token });
    expect(readCredential(`bearer ${jwt}`)).toEqual({ kind: 'jwt', value: jwt });
  });

  it.each([
    ['ausente', undefined],
    ['vazio', ''],
    ['sem Bearer', jwt],
    ['Bearer sem valor', 'Bearer '],
    ['duas partes', 'Bearer a.b'],
    ['quatro partes', 'Bearer a.b.c.d'],
    ['parte vazia', 'Bearer a..c'],
    ['caractere fora do base64url', 'Bearer a.b.c+d'],
    ['dois espaços', `Bearer  ${jwt}`],
    ['valor a mais', `Bearer ${jwt} extra`],
    ['token no formato errado', 'Bearer envp_curto'],
    ['chave de outro tipo', 'Bearer sb_secret_qualquercoisa'],
  ])('recusa: %s', (_name, header) => {
    expect(readCredential(header)).toBeNull();
  });

  it('recusa um cabeçalho de mais de 4096 caracteres antes de olhar o resto', () => {
    const big = `Bearer ${'a'.repeat(2000)}.${'b'.repeat(2000)}.${'c'.repeat(200)}`;
    expect(big.length).toBeGreaterThan(4096);
    expect(readCredential(big)).toBeNull();
    const fits = `Bearer ${'a'.repeat(2000)}.${'b'.repeat(2000)}.${'c'.repeat(80)}`;
    expect(fits.length).toBeLessThanOrEqual(4096);
    expect(readCredential(fits)?.kind).toBe('jwt');
  });
});
