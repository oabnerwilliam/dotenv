import { repositoryListSchema } from '@env/shared';
import type { SafeFetch, SafeResponse } from '../../../common/safe-fetch';
import { SafeFetchError } from '../../../common/safe-fetch';
import { ProviderError } from '../../types';
import { GitHubCodeProvider } from '../github-code-provider';

const TOKEN = 'ghp_segredo_que_nunca_vaza';
const CONNECTION = { baseUrl: null, token: TOKEN };

type Call = { url: string; headers: Record<string, string>; signal?: AbortSignal };

// Um GitHub de mentira: cada resposta é escolhida pelo endereço pedido.
function fakeGitHub(routes: (url: string) => Partial<SafeResponse> | Error) {
  const calls: Call[] = [];
  const safeFetch: SafeFetch = async (url, init) => {
    calls.push({ url, headers: init?.headers ?? {}, signal: init?.signal });
    const answer = routes(url);
    if (answer instanceof Error) throw answer;
    return { status: 200, headers: {}, body: '', ...answer };
  };
  return { provider: new GitHubCodeProvider(safeFetch), calls };
}

const repo = (fullName: string, extra: object = {}) => ({
  full_name: fullName,
  html_url: `https://git.acme.example/${fullName}`,
  default_branch: 'main',
  archived: false,
  disabled: false,
  ...extra,
});
const json = (value: unknown, headers: Record<string, string> = {}) => ({
  status: 200,
  headers,
  body: JSON.stringify(value),
});

describe('validar o token', () => {
  const check = async (answer: Partial<SafeResponse>) =>
    fakeGitHub(() => answer).provider.validateCredential(CONNECTION);

  it('200: conectada', async () => {
    expect(await check(json({ login: 'alex' }))).toBe('ok');
  });

  it('401: token inválido', async () => {
    expect(await check({ status: 401 })).toBe('invalid_credential');
  });

  it('403 com o limite esgotado ou com espera pedida: limite atingido', async () => {
    expect(await check({ status: 403, headers: { 'x-ratelimit-remaining': '0' } })).toBe(
      'rate_limited',
    );
    expect(await check({ status: 403, headers: { 'retry-after': '60' } })).toBe('rate_limited');
    expect(await check({ status: 429 })).toBe('rate_limited');
  });

  it('403 sem limite e 404: sem acesso', async () => {
    expect(await check({ status: 403, headers: { 'x-ratelimit-remaining': '4999' } })).toBe(
      'no_access',
    );
    expect(await check({ status: 404 })).toBe('no_access');
  });

  it('erro do GitHub ou resposta estranha: lança, para a tela dizer que não conseguiu falar', async () => {
    await expect(check({ status: 502 })).rejects.toBeInstanceOf(ProviderError);
    await expect(check({ status: 418 })).rejects.toBeInstanceOf(ProviderError);
  });

  it('falha de rede passa adiante sem citar o token', async () => {
    const { provider } = fakeGitHub(() => new SafeFetchError('timeout'));
    const error = await provider.validateCredential(CONNECTION).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SafeFetchError);
    expect(String((error as Error).message)).not.toContain(TOKEN);
  });

  it('pede /user só com leitura, com os cabeçalhos do GitHub', async () => {
    const { provider, calls } = fakeGitHub(() => json({}));
    await provider.validateCredential(CONNECTION);
    expect(calls).toEqual([
      {
        url: 'https://api.github.com/user',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'dotenv-env',
        },
      },
    ]);
  });
});

describe('endereço da API', () => {
  const urlFor = async (baseUrl: string | null) => {
    const { provider, calls } = fakeGitHub(() => json({}));
    await provider.validateCredential({ baseUrl, token: TOKEN });
    return calls[0]?.url;
  };

  it('sem endereço próprio, o GitHub público', async () => {
    expect(await urlFor(null)).toBe('https://api.github.com/user');
  });

  it('com endereço próprio, a API fica em /api/v3 (com ou sem barra e sem repetir)', async () => {
    expect(await urlFor('https://git.acme.example')).toBe('https://git.acme.example/api/v3/user');
    expect(await urlFor('https://git.acme.example/')).toBe('https://git.acme.example/api/v3/user');
    expect(await urlFor('https://git.acme.example/api/v3')).toBe(
      'https://git.acme.example/api/v3/user',
    );
  });
});

describe('listar repositórios', () => {
  it('lista o que o token enxerga, no formato da API, sem arquivados nem desativados', async () => {
    const { provider } = fakeGitHub(() =>
      json([
        repo('acme/atlas-ui'),
        repo('acme/antigo', { archived: true }),
        repo('acme/parado', { disabled: true }),
        repo('acme/atlas-server', { default_branch: 'develop' }),
      ]),
    );
    const list = await provider.listRepositories(CONNECTION);
    expect(repositoryListSchema.parse(list)).toEqual({
      repositories: [
        {
          externalId: 'acme/atlas-ui',
          name: 'atlas-ui',
          url: 'https://git.acme.example/acme/atlas-ui',
          defaultBranch: 'main',
        },
        {
          externalId: 'acme/atlas-server',
          name: 'atlas-server',
          url: 'https://git.acme.example/acme/atlas-server',
          defaultBranch: 'develop',
        },
      ],
      complete: true,
    });
  });

  it('ignora itens malformados em vez de quebrar', async () => {
    const { provider } = fakeGitHub(() =>
      json([
        repo('acme/ok'),
        { full_name: 42 },
        repo('sem-barra'),
        repo('acme/../x'),
        repo('acme/http', { html_url: 'http://git.acme.example/acme/http' }),
        repo('acme/sem-branch', { default_branch: undefined }),
        null,
      ]),
    );
    const { repositories } = await provider.listRepositories(CONNECTION);
    expect(repositories.map((item) => item.externalId)).toEqual(['acme/ok']);
  });

  it('segue as páginas pelo cabeçalho Link até acabarem', async () => {
    const { provider, calls } = fakeGitHub((url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      const next: Record<string, string> =
        page < 3
          ? { link: `<https://api.github.com/user/repos?page=${page + 1}>; rel="next"` }
          : {};
      return json([repo(`acme/r${page}`)], next);
    });
    const list = await provider.listRepositories(CONNECTION);
    expect(list.repositories.map((item) => item.externalId)).toEqual([
      'acme/r1',
      'acme/r2',
      'acme/r3',
    ]);
    expect(list.complete).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[0]!.url).toBe(
      'https://api.github.com/user/repos?per_page=100&sort=full_name&affiliation=owner%2Ccollaborator%2Corganization_member&page=1',
    );
  });

  it('para no limite de páginas e avisa que a lista está incompleta', async () => {
    const { provider, calls } = fakeGitHub(() =>
      json([repo('acme/r')], { link: '<https://api.github.com/user/repos?page=9>; rel="next"' }),
    );
    const list = await provider.listRepositories(CONNECTION);
    expect(calls).toHaveLength(5);
    expect(list.complete).toBe(false);
  });

  it.each([
    [401, 'invalid_credential'],
    [403, 'no_access'],
    [404, 'no_access'],
    [500, 'unavailable'],
  ] as const)('resposta %i vira o motivo %s', async (status, reason) => {
    const { provider } = fakeGitHub(() => ({ status, body: `{"message":"${TOKEN}"}` }));
    const error = await provider.listRepositories(CONNECTION).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).reason).toBe(reason);
    // O texto do GitHub poderia citar o token: nunca vai para o erro.
    expect((error as ProviderError).message).not.toContain(TOKEN);
  });

  it('403 com limite esgotado vira limite atingido', async () => {
    const { provider } = fakeGitHub(() => ({
      status: 403,
      headers: { 'x-ratelimit-remaining': '0' },
    }));
    await expect(provider.listRepositories(CONNECTION)).rejects.toMatchObject({
      reason: 'rate_limited',
    });
  });

  it('resposta que não é uma lista: indisponível', async () => {
    for (const body of ['não é json', '{"a":1}', 'null']) {
      const { provider } = fakeGitHub(() => ({ status: 200, body }));
      await expect(provider.listRepositories(CONNECTION)).rejects.toMatchObject({
        reason: 'unavailable',
      });
    }
  });
});

describe('listar ambientes de um repositório', () => {
  it('devolve os nomes, como o GitHub os escreve', async () => {
    const { provider, calls } = fakeGitHub(() =>
      json({ total_count: 2, environments: [{ name: 'lyra' }, { name: 'hydra-hml' }, { id: 1 }] }),
    );
    expect(await provider.listEnvironments(CONNECTION, 'acme/atlas-ui')).toEqual([
      'lyra',
      'hydra-hml',
    ]);
    expect(calls[0]!.url).toBe(
      'https://api.github.com/repos/acme/atlas-ui/environments?per_page=100',
    );
  });

  it('404 (sem ambientes neste plano ou repositório sem acesso) vira lista vazia', async () => {
    const { provider } = fakeGitHub(() => ({ status: 404 }));
    expect(await provider.listEnvironments(CONNECTION, 'acme/atlas-ui')).toEqual([]);
  });

  it('401 e limite de requisições viram erro com o motivo', async () => {
    await expect(
      fakeGitHub(() => ({ status: 401 })).provider.listEnvironments(CONNECTION, 'acme/atlas-ui'),
    ).rejects.toMatchObject({ reason: 'invalid_credential' });
    await expect(
      fakeGitHub(() => ({
        status: 403,
        headers: { 'x-ratelimit-remaining': '0' },
      })).provider.listEnvironments(CONNECTION, 'acme/atlas-ui'),
    ).rejects.toMatchObject({ reason: 'rate_limited' });
  });

  it.each(['../x', 'acme', 'acme/', '/atlas', 'acme/atlas/ui', 'acme/atlas?x=1', 'acme/a b'])(
    'recusa o caminho %s antes de chamar a plataforma',
    async (path) => {
      const { provider, calls } = fakeGitHub(() => json({ environments: [] }));
      await expect(provider.listEnvironments(CONNECTION, path)).rejects.toMatchObject({
        reason: 'unavailable',
      });
      expect(calls).toHaveLength(0);
    },
  );
});

describe('listar deploys de um repositório', () => {
  const SINCE = new Date('2026-12-01T00:00:00Z');
  const deployment = (id: number, extra: object = {}) => ({
    id,
    ref: 'feat/ACME-12-login',
    sha: 'a'.repeat(40),
    environment: 'lyra',
    created_at: '2026-12-05T10:00:00Z',
    ...extra,
  });
  const status = (state: string, createdAt = '2026-12-05T10:02:00Z') => [
    { state, created_at: createdAt },
  ];

  // Um GitHub falso com a lista de deploys e os status de cada um.
  function withDeployments(list: unknown[], statuses: Record<number, unknown[]> = {}) {
    return fakeGitHub((url) => {
      const match = /\/deployments\/(\d+)\/statuses/.exec(url);
      if (match) return json(statuses[Number(match[1])] ?? status('success'));
      return json(list);
    });
  }

  it('repassa o sinal de cancelamento a todas as chamadas da leitura', async () => {
    const { provider, calls } = withDeployments([deployment(1)]);
    const controller = new AbortController();
    await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE, controller.signal);
    expect(calls.length).toBeGreaterThan(1); // a lista e o status do deploy
    expect(calls.every((call) => call.signal === controller.signal)).toBe(true);
  });

  it('traz ambiente, branch, commit e a hora em que o deploy deu certo', async () => {
    const { provider, calls } = withDeployments([deployment(1)]);
    expect(await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE)).toEqual([
      {
        externalId: '1',
        environment: 'lyra',
        branch: 'feat/ACME-12-login',
        commit: 'a'.repeat(40),
        deployedAt: '2026-12-05T10:02:00.000Z',
      },
    ]);
    expect(calls[0]!.url).toBe(
      'https://api.github.com/repos/acme/atlas-ui/deployments?per_page=50',
    );
    expect(calls[1]!.url).toBe(
      'https://api.github.com/repos/acme/atlas-ui/deployments/1/statuses?per_page=1',
    );
  });

  it('só conta deploy que deu certo (o status mais recente decide)', async () => {
    const { provider } = withDeployments([deployment(1), deployment(2), deployment(3)], {
      1: status('failure'),
      2: status('in_progress'),
      3: [],
    });
    expect(await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE)).toEqual([]);
  });

  it('ignora deploys criados antes do corte e para de paginar neles', async () => {
    const { provider, calls } = withDeployments([
      deployment(1),
      deployment(2, { created_at: '2026-11-20T10:00:00Z' }),
    ]);
    const found = await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE);
    expect(found.map((item) => item.externalId)).toEqual(['1']);
    expect(calls.filter((call) => call.url.includes('/deployments?'))).toHaveLength(1);
  });

  it('segue a próxima página enquanto os deploys forem recentes', async () => {
    const page1 = Array.from({ length: 2 }, (_, i) => deployment(10 + i));
    const { provider, calls } = fakeGitHub((url) => {
      if (url.includes('/statuses')) return json(status('success'));
      if (url.includes('page=2')) return json([deployment(30)]);
      return json(page1, { link: '<https://api.github.com/x?page=2>; rel="next"' });
    });
    const found = await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE);
    expect(found.map((item) => item.externalId)).toEqual(['10', '11', '30']);
    expect(calls.some((call) => call.url.includes('page=2'))).toBe(true);
  });

  it('descarta deploy cuja ref é um commit (a branch não é conhecida), longo demais e malformado', async () => {
    const { provider } = withDeployments([
      deployment(1, { ref: 'a'.repeat(40) }),
      deployment(2, { ref: 'aaaaaaa' }),
      deployment(3, { environment: '' }),
      // Maior que o limite do aviso do pipeline: fica de fora.
      deployment(6, { ref: `feat/${'x'.repeat(256)}` }),
      deployment(7, { environment: 'e'.repeat(101) }),
      { id: 4 },
      'texto',
      deployment(5, { ref: 'main' }),
    ]);
    const found = await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE);
    expect(found.map((item) => item.externalId)).toEqual(['5']);
  });

  it('um deploy sem permissão de ver os status não derruba os outros', async () => {
    const { provider } = fakeGitHub((url) => {
      if (url.includes('/deployments/1/statuses')) return { status: 404 };
      if (url.includes('/statuses')) return json(status('success'));
      return json([deployment(1), deployment(2)]);
    });
    const found = await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE);
    expect(found.map((item) => item.externalId)).toEqual(['2']);
  });

  it('404 na lista: repositório sem deploys ou sem acesso, lista vazia', async () => {
    const { provider } = fakeGitHub(() => ({ status: 404 }));
    expect(await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE)).toEqual([]);
  });

  it('401 e limite de requisições viram erro com o motivo, sem citar o token', async () => {
    await expect(
      fakeGitHub(() => ({ status: 401, body: TOKEN })).provider.listDeployments(
        CONNECTION,
        'acme/atlas-ui',
        SINCE,
      ),
    ).rejects.toMatchObject({ reason: 'invalid_credential' });
    const error = await fakeGitHub(() => ({
      status: 403,
      headers: { 'x-ratelimit-remaining': '0' },
    }))
      .provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE)
      .catch((caught: Error) => caught);
    expect(error).toMatchObject({ reason: 'rate_limited' });
    expect(String(error)).not.toContain(TOKEN);
  });

  it('resposta que não é uma lista vira erro', async () => {
    const { provider } = fakeGitHub(() => json({ message: 'ok' }));
    await expect(
      provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE),
    ).rejects.toMatchObject({ reason: 'unavailable' });
  });

  it('limita quantos deploys consulta por vez', async () => {
    const many = Array.from({ length: 80 }, (_, i) => deployment(i + 1));
    const { provider, calls } = withDeployments(many);
    const found = await provider.listDeployments(CONNECTION, 'acme/atlas-ui', SINCE);
    expect(found).toHaveLength(30);
    expect(calls.filter((call) => call.url.includes('/statuses'))).toHaveLength(30);
  });

  it.each(['../x', 'acme', 'acme/atlas?x=1'])('recusa o caminho %s sem chamar', async (path) => {
    const { provider, calls } = withDeployments([]);
    await expect(provider.listDeployments(CONNECTION, path, SINCE)).rejects.toMatchObject({
      reason: 'unavailable',
    });
    expect(calls).toHaveLength(0);
  });
});
