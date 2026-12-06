import { createSafeFetch, SafeFetchError, type Transport } from '../safe-fetch';

const PUBLIC_IP = '203.0.113.10';
const ok = { status: 200, headers: { 'x-a': 'b' }, body: '{}' };

function build(options: {
  hosts?: Record<string, string[]>;
  transport?: Transport;
  allowPrivate?: boolean;
}) {
  const calls: Parameters<Transport>[0][] = [];
  const transport: Transport =
    options.transport ??
    (async (target) => {
      calls.push(target);
      return ok;
    });
  const hosts = options.hosts ?? { 'api.acme.example': [PUBLIC_IP] };
  const safeFetch = createSafeFetch({
    allowPrivate: options.allowPrivate ?? false,
    resolve: async (host) => {
      const found = hosts[host];
      if (!found) throw new Error('ENOTFOUND');
      return found;
    },
    transport,
  });
  return { safeFetch, calls };
}

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: unknown) => (error instanceof SafeFetchError ? error.code : 'outro erro'),
  );

describe('safeFetch', () => {
  it('conecta no IP já conferido, mantendo o nome para o certificado', async () => {
    const { safeFetch, calls } = build({});
    const response = await safeFetch('https://api.acme.example/user?x=1', {
      headers: { Authorization: 'Bearer segredo' },
    });
    expect(response).toEqual(ok);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      address: PUBLIC_IP,
      method: 'GET',
      headers: { Authorization: 'Bearer segredo' },
    });
    expect(calls[0]!.url.host).toBe('api.acme.example');
    expect(calls[0]!.url.pathname + calls[0]!.url.search).toBe('/user?x=1');
  });

  it('só https, sem usuário e senha, e endereço válido', async () => {
    const { safeFetch, calls } = build({});
    expect(await code(safeFetch('http://api.acme.example/'))).toBe('insecure');
    expect(await code(safeFetch('https://u:p@api.acme.example/'))).toBe('insecure');
    expect(await code(safeFetch('não é um endereço'))).toBe('insecure');
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['loopback', '127.0.0.1'],
    ['metadados de nuvem', '169.254.169.254'],
    ['rede privada', '10.0.0.5'],
    ['IPv6 de loopback', '::1'],
  ])('recusa nome que resolve para %s', async (_name, ip) => {
    const { safeFetch, calls } = build({ hosts: { 'api.acme.example': [ip] } });
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('forbidden_address');
    expect(calls).toHaveLength(0);
  });

  it('um IP proibido entre vários basta para recusar', async () => {
    const { safeFetch } = build({ hosts: { 'api.acme.example': [PUBLIC_IP, '127.0.0.1'] } });
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('forbidden_address');
  });

  it('IP escrito no endereço e localhost também passam pela conferência', async () => {
    const { safeFetch, calls } = build({});
    expect(await code(safeFetch('https://127.0.0.1/'))).toBe('forbidden_address');
    expect(await code(safeFetch('https://[::1]/'))).toBe('forbidden_address');
    expect(await code(safeFetch('https://localhost/'))).toBe('forbidden_address');
    expect(await code(safeFetch('https://app.localhost/'))).toBe('forbidden_address');
    expect(calls).toHaveLength(0);
  });

  it('faixa privada só com opt-in da instalação; loopback nunca', async () => {
    const privateHost = { 'git.acme.example': ['10.0.0.5'] };
    expect(
      await code(
        build({ hosts: privateHost, allowPrivate: true }).safeFetch('https://git.acme.example/'),
      ),
    ).toBe('ok');
    const loop = { 'git.acme.example': ['127.0.0.1'] };
    expect(
      await code(build({ hosts: loop, allowPrivate: true }).safeFetch('https://git.acme.example/')),
    ).toBe('forbidden_address');
  });

  it('nome que não resolve ou resolve para nada falha sem conectar', async () => {
    const { safeFetch, calls } = build({ hosts: { 'vazio.acme.example': [] } });
    expect(await code(safeFetch('https://nao-existe.acme.example/'))).toBe('network');
    expect(await code(safeFetch('https://vazio.acme.example/'))).toBe('network');
    expect(calls).toHaveLength(0);
  });

  it('o IP é conferido a cada chamada: a troca do DNS depois não vence a proteção', async () => {
    const hosts: Record<string, string[]> = { 'api.acme.example': [PUBLIC_IP] };
    const { safeFetch } = build({ hosts });
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('ok');
    hosts['api.acme.example'] = ['169.254.169.254'];
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('forbidden_address');
  });

  it.each([301, 302, 307, 308])('não segue redirecionamento (%i)', async (status) => {
    const { safeFetch } = build({
      transport: async () => ({ status, headers: { location: 'https://127.0.0.1/' }, body: '' }),
    });
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('redirect');
  });

  it('repassa falhas do transporte como erro de rede, sem a mensagem original', async () => {
    const { safeFetch } = build({
      transport: async () => {
        throw new Error('connect ECONNREFUSED 203.0.113.10:443 Bearer segredo');
      },
    });
    const error = await safeFetch('https://api.acme.example/', {
      headers: { Authorization: 'Bearer segredo' },
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SafeFetchError);
    expect((error as SafeFetchError).code).toBe('network');
    expect((error as SafeFetchError).message).not.toContain('segredo');
    expect((error as SafeFetchError).message).not.toContain('acme');
  });

  it('mantém o erro do transporte quando ele já é nosso (tempo, tamanho)', async () => {
    for (const failure of ['timeout', 'too_large'] as const) {
      const { safeFetch } = build({
        transport: async () => {
          throw new SafeFetchError(failure);
        },
      });
      expect(await code(safeFetch('https://api.acme.example/'))).toBe(failure);
    }
  });

  it('o tempo limite e o tamanho máximo têm padrão e podem ser trocados', async () => {
    const { safeFetch, calls } = build({});
    await safeFetch('https://api.acme.example/');
    await safeFetch('https://api.acme.example/', { timeoutMs: 1000 });
    expect(calls[0]!.timeoutMs).toBe(10_000);
    expect(calls[1]!.timeoutMs).toBe(1000);
    expect(calls[0]!.maxBytes).toBe(2 * 1024 * 1024);
  });
});
