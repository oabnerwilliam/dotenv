import { randomBytes } from 'node:crypto';
import { decryptToken, encryptToken, parseKeyRing } from '../crypto';

const key = () => randomBytes(32).toString('base64');
const K1 = key();
const K2 = key();
const ID = '5f6ad2c8-5a8e-4c3a-9a40-0d5f2c0a1b11';
const OTHER_ID = '6a7be3d9-6b9f-4d4b-8b51-1e6a3d1b2c22';

describe('parseKeyRing', () => {
  it('aceita uma chave de 32 bytes em base64', () => {
    expect(() => parseKeyRing(K1, 1)).not.toThrow();
  });

  it.each([
    ['curta', Buffer.from('curta').toString('base64')],
    ['vazia', ''],
    ['não é base64', '***'],
  ])('recusa chave %s sem repetir o valor', (_nome, bad) => {
    let message = '';
    try {
      parseKeyRing(bad, 1);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('CONNECTION_ENCRYPTION_KEY');
    if (bad) expect(message).not.toContain(bad);
  });

  it('recusa versão repetida entre a atual e as antigas', () => {
    expect(() => parseKeyRing(K1, 2, `2:${K2}`)).toThrow('CONNECTION_ENCRYPTION_OLD_KEYS');
  });

  it('recusa chave antiga mal formada', () => {
    expect(() => parseKeyRing(K1, 2, 'um:abc')).toThrow('CONNECTION_ENCRYPTION_OLD_KEYS');
  });
});

describe('encryptToken / decryptToken', () => {
  const ring = parseKeyRing(K1, 1);

  it('ida e volta', () => {
    const cipher = encryptToken('tok_abc123', ring, ID);
    expect(decryptToken(cipher, ring, ID)).toBe('tok_abc123');
  });

  it('o texto cifrado não contém o token e muda a cada cifra', () => {
    const a = encryptToken('tok_abc123', ring, ID);
    const b = encryptToken('tok_abc123', ring, ID);
    expect(a).not.toContain('tok_abc123');
    expect(a).not.toBe(b);
    expect(a.startsWith('1.')).toBe(true);
  });

  it('não abre em outra conexão (dado associado diferente)', () => {
    const cipher = encryptToken('tok_abc123', ring, ID);
    expect(() => decryptToken(cipher, ring, OTHER_ID)).toThrow();
  });

  it('recusa texto adulterado', () => {
    const cipher = encryptToken('tok_abc123', ring, ID);
    const parts = cipher.split('.');
    const last = parts[3]!;
    parts[3] = (last[0] === 'A' ? 'B' : 'A') + last.slice(1);
    expect(() => decryptToken(parts.join('.'), ring, ID)).toThrow();
    expect(() => decryptToken('lixo', ring, ID)).toThrow();
  });

  it('recusa tag e IV de tamanho errado (tag curta seria fácil de forjar)', () => {
    const [version, iv, tag, text] = encryptToken('tok_abc123', ring, ID).split('.') as [
      string,
      string,
      string,
      string,
    ];
    const shortTag = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
    const shortIv = Buffer.from(iv, 'base64url').subarray(0, 8).toString('base64url');
    expect(() => decryptToken([version, iv, shortTag, text].join('.'), ring, ID)).toThrow();
    expect(() => decryptToken([version, shortIv, tag, text].join('.'), ring, ID)).toThrow();
  });

  it('a mensagem de erro nunca traz o token nem a chave', () => {
    const cipher = encryptToken('tok_abc123', ring, ID);
    let message = '';
    try {
      decryptToken(cipher, parseKeyRing(K2, 1), ID);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toContain('tok_abc123');
    expect(message).not.toContain(K1);
    expect(message).not.toContain(K2);
  });

  it('rotação: texto da chave antiga abre; a chave nova cifra com a versão nova', () => {
    const old = encryptToken('tok_abc123', ring, ID);
    const rotated = parseKeyRing(K2, 2, `1:${K1}`);
    expect(decryptToken(old, rotated, ID)).toBe('tok_abc123');
    expect(encryptToken('x', rotated, ID).startsWith('2.')).toBe(true);
  });

  it('versão desconhecida não abre', () => {
    const old = encryptToken('tok_abc123', ring, ID);
    expect(() => decryptToken(old, parseKeyRing(K2, 2), ID)).toThrow();
  });
});
