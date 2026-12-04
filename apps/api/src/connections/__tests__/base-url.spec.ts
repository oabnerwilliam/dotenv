import { AppError } from '../../common/app-error';
import { assertSafeBaseUrl, isForbiddenAddress } from '../base-url';

const resolver = (map: Record<string, string[]>) => async (host: string) => {
  const found = map[host];
  if (!found) throw new Error('ENOTFOUND');
  return found;
};

async function messageOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('VALIDATION');
    expect(Object.keys((error as AppError).fields ?? {})).toEqual(['baseUrl']);
    return (error as AppError).fields!.baseUrl!;
  }
}

describe('isForbiddenAddress', () => {
  it.each([
    '127.0.0.1',
    '127.5.5.5',
    '0.0.0.0',
    '169.254.169.254',
    '169.254.1.1',
    '::1',
    '::',
    'fe80::1',
    'fd00:ec2::254',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '224.0.0.1',
    '255.255.255.255',
    '100.100.100.200',
    '192.0.0.8',
    '192.0.2.1',
    '198.18.0.1',
    '::7f00:1',
    '::a9fe:a9fe',
    '64:ff9b::7f00:1',
    '64:ff9b::a9fe:a9fe',
    '2002:7f00:1::',
    '2002:a9fe:a9fe::1',
    'fec0::1',
    '::ffff:7f00:1',
    '::ffff:0.0.0.0',
  ])('%s é sempre proibido', (ip) => {
    expect(isForbiddenAddress(ip, false)).toBe(true);
    expect(isForbiddenAddress(ip, true)).toBe(true);
  });

  it.each([
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '100.64.0.1',
    'fc00::1',
    '::ffff:10.0.0.1',
  ])('%s é rede privada: proibido, salvo com opt-in', (ip) => {
    expect(isForbiddenAddress(ip, false)).toBe(true);
    expect(isForbiddenAddress(ip, true)).toBe(false);
  });

  it.each(['8.8.8.8', '172.32.0.1', '1.1.1.1', '2606:4700:4700::1111'])('%s é público', (ip) => {
    expect(isForbiddenAddress(ip, false)).toBe(false);
  });
});

describe('assertSafeBaseUrl', () => {
  const resolve = resolver({
    'git.acme.example': ['203.0.113.10'],
    'misto.acme.example': ['203.0.113.10', '10.0.0.5'],
    'interno.acme.example': ['10.0.0.5'],
    'meta.acme.example': ['169.254.169.254'],
  });
  const strict = { allowPrivate: false, resolve };

  it('aceita https para um nome público', async () => {
    await expect(assertSafeBaseUrl('https://git.acme.example/x', strict)).resolves.toBeUndefined();
  });

  it('aceita IP público literal', async () => {
    await expect(assertSafeBaseUrl('https://8.8.8.8', strict)).resolves.toBeUndefined();
  });

  it.each([
    ['http://git.acme.example', 'O endereço base precisa usar https.'],
    ['ftp://git.acme.example', 'O endereço base precisa usar https.'],
    ['https://user:senha@git.acme.example', 'O endereço base não pode ter usuário nem senha.'],
    ['isto não é url', 'Informe um endereço válido, como https://git.acme.example.'],
  ])('recusa %s', async (url, message) => {
    expect(await messageOf(assertSafeBaseUrl(url, strict))).toBe(message);
  });

  it.each([
    'https://localhost',
    'https://app.localhost',
    'https://127.0.0.1',
    'https://2130706433',
    'https://0x7f.1',
    'https://[::1]',
    'https://169.254.169.254/latest/meta-data',
    'https://meta.acme.example',
    'https://interno.acme.example',
    'https://misto.acme.example',
    'https://10.0.0.1',
  ])('recusa o destino interno %s', async (url) => {
    expect(await messageOf(assertSafeBaseUrl(url, strict))).toBe(
      'O endereço precisa apontar para um servidor público.',
    );
  });

  it('com opt-in aceita rede privada, mas nunca loopback nem metadados', async () => {
    const lax = { allowPrivate: true, resolve };
    await expect(assertSafeBaseUrl('https://interno.acme.example', lax)).resolves.toBeUndefined();
    await expect(assertSafeBaseUrl('https://10.0.0.1', lax)).resolves.toBeUndefined();
    expect(await messageOf(assertSafeBaseUrl('https://meta.acme.example', lax))).toBe(
      'O endereço precisa apontar para um servidor público.',
    );
    expect(await messageOf(assertSafeBaseUrl('https://127.0.0.1', lax))).toBe(
      'O endereço precisa apontar para um servidor público.',
    );
  });

  it('nome que não resolve é recusado com mensagem própria', async () => {
    expect(await messageOf(assertSafeBaseUrl('https://nao-existe.acme.example', strict))).toBe(
      'Não foi possível encontrar este endereço.',
    );
  });
});
