// Cifra dos tokens de plataforma: AES-256-GCM. O texto guardado tem o formato
// `versão.iv.tag.texto` (partes em base64url). O id da conexão entra como dado associado: um texto
// copiado para outra linha do banco não abre. Nenhuma mensagem de erro traz o token nem a chave.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface KeyRing {
  current: { version: number; key: Buffer };
  old: Map<number, Buffer>;
}

function decodeKey(value: string): Buffer | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const key = Buffer.from(value, 'base64');
  return key.length === KEY_BYTES ? key : null;
}

// `oldKeys` tem o formato `versão:chave,versão:chave`, para abrir textos cifrados com chaves
// anteriores durante uma rotação.
export function parseKeyRing(
  currentKey: string,
  currentVersion: number,
  oldKeys?: string,
): KeyRing {
  const key = decodeKey(currentKey);
  if (!key) {
    throw new Error('CONNECTION_ENCRYPTION_KEY precisa ter 32 bytes em base64.');
  }
  const old = new Map<number, Buffer>();
  for (const item of (oldKeys ?? '').split(',').filter(Boolean)) {
    const [version, value = ''] = item.split(':');
    const number = Number(version);
    const oldKey = decodeKey(value);
    if (!Number.isInteger(number) || number < 1 || !oldKey) {
      throw new Error('CONNECTION_ENCRYPTION_OLD_KEYS precisa ter o formato versão:chave.');
    }
    if (number === currentVersion || old.has(number)) {
      throw new Error('CONNECTION_ENCRYPTION_OLD_KEYS repete uma versão de chave.');
    }
    old.set(number, oldKey);
  }
  return { current: { version: currentVersion, key }, old };
}

export function encryptToken(plain: string, ring: KeyRing, associatedData: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', ring.current.key, iv);
  cipher.setAAD(Buffer.from(associatedData));
  const text = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), text].map((part) => part.toString('base64url'));
  return [ring.current.version, ...parts].join('.');
}

export function decryptToken(payload: string, ring: KeyRing, associatedData: string): string {
  const [version, iv, tag, text, ...rest] = payload.split('.');
  const key =
    Number(version) === ring.current.version ? ring.current.key : ring.old.get(Number(version));
  if (!key || !iv || !tag || !text || rest.length > 0) {
    throw new Error('Não foi possível abrir a credencial.');
  }
  try {
    const ivBytes = Buffer.from(iv, 'base64url');
    const tagBytes = Buffer.from(tag, 'base64url');
    // O Node aceita uma tag mais curta que 16 bytes, e quem escrevesse no banco poderia forjar a
    // credencial com 2^-32 de chance em vez de 2^-128. O tamanho é conferido aqui.
    if (ivBytes.length !== IV_BYTES || tagBytes.length !== TAG_BYTES) {
      throw new Error('formato');
    }
    const decipher = createDecipheriv('aes-256-gcm', key, ivBytes, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(associatedData));
    decipher.setAuthTag(tagBytes);
    return Buffer.concat([
      decipher.update(Buffer.from(text, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Não foi possível abrir a credencial.');
  }
}
