import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  createSafeFetch,
  createTransport,
  SafeFetchError,
  type Transport,
  type TransportTarget,
} from '../safe-fetch';

const PUBLIC_IP = '203.0.113.10';
const ok = { status: 200, headers: { 'x-a': 'b' }, body: '{}' };

function build(options: {
  hosts?: Record<string, string[]>;
  transport?: Transport;
  allowPrivate?: boolean;
  now?: () => number;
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
    now: options.now,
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

  it('um IP que não conecta passa para o próximo; erro que não é de rede não', async () => {
    const tried: string[] = [];
    const { safeFetch } = build({
      hosts: { 'api.acme.example': ['2001:db8::1', PUBLIC_IP] },
      transport: async ({ address }) => {
        tried.push(address);
        if (address.includes(':')) throw new Error('ENETUNREACH');
        return ok;
      },
    });
    expect(await safeFetch('https://api.acme.example/')).toEqual(ok);
    expect(tried).toEqual(['2001:db8::1', PUBLIC_IP]);

    const timed: string[] = [];
    const slow = build({
      hosts: { 'api.acme.example': [PUBLIC_IP, '203.0.113.11'] },
      transport: async ({ address }) => {
        timed.push(address);
        throw new SafeFetchError('timeout');
      },
    });
    expect(await code(slow.safeFetch('https://api.acme.example/'))).toBe('timeout');
    expect(timed).toEqual([PUBLIC_IP]);
  });

  it('todos os IPs falhando: erro de rede', async () => {
    const { safeFetch } = build({
      hosts: { 'api.acme.example': [PUBLIC_IP, '203.0.113.11'] },
      transport: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    expect(await code(safeFetch('https://api.acme.example/'))).toBe('network');
  });

  it('o tempo limite e o tamanho máximo têm padrão e podem ser trocados', async () => {
    // Relógio parado: o prazo restante é exatamente o pedido, sem depender do tempo real.
    const { safeFetch, calls } = build({ now: () => 1_000_000 });
    await safeFetch('https://api.acme.example/');
    await safeFetch('https://api.acme.example/', { timeoutMs: 1000 });
    expect(calls[0]!.timeoutMs).toBe(10_000);
    expect(calls[1]!.timeoutMs).toBe(1000);
    expect(calls[0]!.maxBytes).toBe(2 * 1024 * 1024);
  });

  it('o prazo é total: sem tempo sobrando para o próximo IP, dá timeout', async () => {
    let clock = 0;
    const { safeFetch } = build({
      now: () => clock,
      hosts: { 'api.acme.example': ['2001:db8::1', PUBLIC_IP] },
      transport: async () => {
        clock += 1500; // o primeiro IP gasta mais que o prazo inteiro e falha como rede
        throw new Error('ENETUNREACH');
      },
    });
    expect(await code(safeFetch('https://api.acme.example/', { timeoutMs: 1000 }))).toBe('timeout');
  });

  it('um sinal já cancelado não conecta; o transporte recebe o sinal', async () => {
    const { safeFetch, calls } = build({});
    const controller = new AbortController();
    await safeFetch('https://api.acme.example/', { signal: controller.signal });
    expect(calls[0]!.signal).toBe(controller.signal);

    controller.abort();
    expect(await code(safeFetch('https://api.acme.example/', { signal: controller.signal }))).toBe(
      'timeout',
    );
    expect(calls).toHaveLength(1);
  });

  it('cancelar no meio da resposta interrompe a espera, sem esperar o prazo', async () => {
    // Quando o sinal dispara, o transporte falha com 'timeout' (o único a cancelar é o prazo).
    const { safeFetch } = build({
      transport: ({ signal }) =>
        new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(new SafeFetchError('timeout')));
        }),
    });
    const controller = new AbortController();
    const pending = code(safeFetch('https://api.acme.example/', { signal: controller.signal }));
    controller.abort();
    expect(await pending).toBe('timeout');
  });
});

// O transporte de verdade, num servidor local sem certificado (só o `request` é trocado).
describe('transporte', () => {
  let server: Server;
  let port: number;
  let handler: Parameters<typeof createServer>[1];

  beforeAll(async () => {
    server = createServer((req, res) => handler?.(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const send = (overrides: Partial<TransportTarget> = {}) =>
    createTransport(httpRequest as never)({
      url: new URL(`https://api.acme.example:${port}/x?y=1`),
      address: '127.0.0.1',
      method: 'GET',
      headers: { Authorization: 'Bearer segredo' },
      timeoutMs: 2000,
      maxBytes: 1024,
      ...overrides,
    });

  it('conecta no IP, manda o nome em Host e devolve status, cabeçalhos e corpo', async () => {
    let seen: Record<string, unknown> = {};
    handler = (req, res) => {
      seen = { host: req.headers.host, auth: req.headers.authorization, url: req.url };
      res.writeHead(200, { 'x-a': 'b' });
      res.end('{"ok":true}');
    };
    const response = await send();
    expect(response).toMatchObject({ status: 200, body: '{"ok":true}' });
    expect(response.headers['x-a']).toBe('b');
    expect(seen).toEqual({
      host: `api.acme.example:${port}`,
      auth: 'Bearer segredo',
      url: '/x?y=1',
    });
  });

  it('corta a resposta maior que o máximo', async () => {
    handler = (_req, res) => res.end('a'.repeat(5000));
    await expect(send()).rejects.toMatchObject({ code: 'too_large' });
  });

  it('o prazo vale para a resposta inteira, mesmo que ela comece e pare', async () => {
    handler = (_req, res) => {
      res.write('começo');
    };
    await expect(send({ timeoutMs: 200 })).rejects.toMatchObject({ code: 'timeout' });
  });

  it('o sinal cancela a requisição em andamento', async () => {
    handler = (_req, res) => {
      res.write('começo');
    };
    const controller = new AbortController();
    const pending = send({ signal: controller.signal });
    setTimeout(() => controller.abort(), 50);
    await expect(pending).rejects.toMatchObject({ code: 'timeout' });
  });

  it('conexão recusada vira erro de rede', async () => {
    await expect(send({ url: new URL('https://api.acme.example:1/') })).rejects.toMatchObject({
      code: 'network',
    });
  });
});
