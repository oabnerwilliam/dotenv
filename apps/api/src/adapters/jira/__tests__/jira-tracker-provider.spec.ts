import type { SafeFetch, SafeResponse } from '../../../common/safe-fetch';
import { SafeFetchError } from '../../../common/safe-fetch';
import { ProviderError } from '../../types';
import { JiraTrackerProvider } from '../jira-tracker-provider';

const TOKEN = 'alex@acme.example:segredo_que_nunca_vaza';
const CONNECTION = { baseUrl: 'https://acme.atlassian.net/', token: TOKEN };

type Call = { url: string; headers: Record<string, string> };

// Um Jira de mentira: cada resposta é escolhida pelo endereço pedido.
function fakeJira(routes: (url: string) => Partial<SafeResponse> | Error) {
  const calls: Call[] = [];
  const safeFetch: SafeFetch = async (url, init) => {
    calls.push({ url, headers: init?.headers ?? {} });
    const answer = routes(url);
    if (answer instanceof Error) throw answer;
    return { status: 200, headers: {}, body: '', ...answer };
  };
  return { provider: new JiraTrackerProvider(safeFetch), calls };
}

const json = (value: unknown) => ({ status: 200, headers: {}, body: JSON.stringify(value) });
const issue = (key: string, extra: object = {}) => ({
  key,
  fields: {
    summary: `Título de ${key}`,
    status: { name: 'Em teste' },
    assignee: { displayName: 'Alex Souza' },
    ...extra,
  },
});

describe('validar o token', () => {
  const check = async (answer: Partial<SafeResponse>) =>
    fakeJira(() => answer).provider.validateCredential(CONNECTION);

  it('200: conectada', async () => {
    expect(await check(json({ accountId: 'x' }))).toBe('ok');
  });

  it('200 que não é a resposta de /myself (site errado, página HTML): lança', async () => {
    await expect(check(json({}))).rejects.toBeInstanceOf(ProviderError);
    await expect(check({ body: '<html>' })).rejects.toBeInstanceOf(ProviderError);
  });

  it('401: token inválido; 429: limite; 403 e 404: sem acesso', async () => {
    expect(await check({ status: 401 })).toBe('invalid_credential');
    expect(await check({ status: 429 })).toBe('rate_limited');
    expect(await check({ status: 403 })).toBe('no_access');
    expect(await check({ status: 404 })).toBe('no_access');
  });

  it('erro do Jira ou resposta estranha: lança', async () => {
    await expect(check({ status: 502 })).rejects.toBeInstanceOf(ProviderError);
    await expect(check({ status: 418 })).rejects.toBeInstanceOf(ProviderError);
  });

  it('token sem e-mail (sem ":") é inválido e nem chama a plataforma', async () => {
    const { provider, calls } = fakeJira(() => json({}));
    const result = await provider.validateCredential({ ...CONNECTION, token: 'so-o-token' });
    expect(result).toBe('invalid_credential');
    expect(calls).toHaveLength(0);
  });

  it('token com e-mail vazio ou sem segredo também é inválido', async () => {
    const { provider, calls } = fakeJira(() => json({ accountId: 'x' }));
    for (const token of [':segredo', 'alex@acme.example:']) {
      expect(await provider.validateCredential({ ...CONNECTION, token })).toBe(
        'invalid_credential',
      );
    }
    expect(calls).toHaveLength(0);
  });

  it('caminho, consulta e âncora do endereço cadastrado não entram na chamada', async () => {
    const { provider, calls } = fakeJira(() => json({ accountId: 'x' }));
    await provider.validateCredential({
      ...CONNECTION,
      baseUrl: 'https://acme.atlassian.net/wiki/?x=1#y',
    });
    expect(calls[0]!.url).toBe('https://acme.atlassian.net/rest/api/3/myself');
  });

  it('sem endereço base não há site para chamar', async () => {
    const { provider, calls } = fakeJira(() => json({}));
    await expect(provider.validateCredential({ ...CONNECTION, baseUrl: null })).rejects.toThrow(
      ProviderError,
    );
    expect(calls).toHaveLength(0);
  });

  it('chama /myself no site, com Basic em base64 e sem barra dupla', async () => {
    const { provider, calls } = fakeJira(() => json({ accountId: 'x' }));
    await provider.validateCredential(CONNECTION);
    expect(calls[0]!.url).toBe('https://acme.atlassian.net/rest/api/3/myself');
    expect(calls[0]!.headers.Authorization).toBe(`Basic ${Buffer.from(TOKEN).toString('base64')}`);
    expect(calls[0]!.headers.Accept).toBe('application/json');
  });

  it('falha de rede passa adiante sem citar o token', async () => {
    const { provider } = fakeJira(() => new SafeFetchError('network'));
    const error = await provider.validateCredential(CONNECTION).catch((e: Error) => e);
    expect(error).toBeInstanceOf(SafeFetchError);
    expect(String((error as Error).message)).not.toContain('segredo');
  });
});

describe('buscar tickets', () => {
  // O autocompletar do Jira sugere as chaves (começo da chave ou de palavras do título); a busca
  // por JQL traz título e status delas.
  const picker = (...sections: string[][]) =>
    json({
      sections: sections.map((keys, index) => ({
        id: index === 0 ? 'hs' : 'cs',
        issues: keys.map((key) => ({ key, summaryText: `Título de ${key}` })),
      })),
    });
  const route =
    (suggestions: Partial<SafeResponse>, found: Partial<SafeResponse>) => (url: string) =>
      new URL(url).pathname === '/rest/api/3/issue/picker' ? suggestions : found;

  it('pede sugestões ao autocompletar e lê título e status delas, na ordem sugerida', async () => {
    const { provider, calls } = fakeJira(
      route(
        picker(['ACME-12'], ['ACME-1', 'ACME-12']),
        json({ issues: [issue('ACME-1'), issue('ACME-12')] }),
      ),
    );
    const found = await provider.searchTickets(CONNECTION, 'acme-1');

    const suggest = new URL(calls[0]!.url);
    expect(suggest.pathname).toBe('/rest/api/3/issue/picker');
    expect(suggest.searchParams.get('query')).toBe('acme-1');
    expect(suggest.searchParams.get('showSubTasks')).toBe('true');
    const read = new URL(calls[1]!.url);
    expect(read.pathname).toBe('/rest/api/3/search/jql');
    expect(read.searchParams.get('jql')).toBe('key in ("ACME-12", "ACME-1")');
    expect(read.searchParams.get('maxResults')).toBe('20');
    expect(read.searchParams.get('fields')).toBe('summary,status,assignee');
    expect(found).toEqual([
      {
        key: 'ACME-12',
        title: 'Título de ACME-12',
        status: 'Em teste',
        assignee: 'Alex Souza',
        url: 'https://acme.atlassian.net/browse/ACME-12',
      },
      expect.objectContaining({ key: 'ACME-1' }),
    ]);
  });

  it('no máximo 20 sugestões; chave fora do formato é ignorada', async () => {
    const keys = Array.from({ length: 25 }, (_, index) => `ACME-${index + 1}`);
    const { provider, calls } = fakeJira(
      route(picker(['nao é chave', ...keys]), json({ issues: [] })),
    );
    await provider.searchTickets(CONNECTION, 'acme');
    const jql = new URL(calls[1]!.url).searchParams.get('jql')!;
    expect(jql).toBe(
      `key in (${keys
        .slice(0, 20)
        .map((key) => `"${key}"`)
        .join(', ')})`,
    );
  });

  it('sem sugestões: não faz a segunda chamada', async () => {
    const { provider, calls } = fakeJira(route(picker([], []), json({ issues: [] })));
    expect(await provider.searchTickets(CONNECTION, 'nada')).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('quebras de linha e tabulações viram espaço', async () => {
    const { provider, calls } = fakeJira(route(picker([]), json({ issues: [] })));
    await provider.searchTickets(CONNECTION, 'a\nb\tc');
    expect(new URL(calls[0]!.url).searchParams.get('query')).toBe('a b c');
  });

  it('texto vazio não chama a plataforma', async () => {
    const { provider, calls } = fakeJira(() => json({ issues: [] }));
    expect(await provider.searchTickets(CONNECTION, '   ')).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('sugestão que a leitura não trouxe (sumiu no meio) fica de fora; item mal formado também', async () => {
    const { provider } = fakeJira(
      route(
        picker(['ACME-2', 'ACME-3', 'ACME-4']),
        json({ issues: [issue('ACME-2', { assignee: null }), { key: 'ACME-4' }, 'lixo'] }),
      ),
    );
    const found = await provider.searchTickets(CONNECTION, 'algo');
    expect(found.map((t) => [t.key, t.assignee])).toEqual([['ACME-2', null]]);
  });

  it('400 na leitura (uma chave deixou de existir): sem resultados, não "indisponível"', async () => {
    const { provider } = fakeJira(route(picker(['ACME-1']), { status: 400 }));
    expect(await provider.searchTickets(CONNECTION, 'acme')).toEqual([]);
  });

  it('recusas viram ProviderError com o motivo; formato inesperado, unavailable', async () => {
    const reason = async (
      suggestions: Partial<SafeResponse>,
      found: Partial<SafeResponse> = json({ issues: [] }),
    ) =>
      fakeJira(route(suggestions, found))
        .provider.searchTickets(CONNECTION, 'x')
        .catch((e: ProviderError) => e.reason);
    expect(await reason({ status: 401 })).toBe('invalid_credential');
    expect(await reason({ status: 429 })).toBe('rate_limited');
    expect(await reason({ status: 403 })).toBe('no_access');
    expect(await reason({ status: 500 })).toBe('unavailable');
    expect(await reason({ body: 'não é json' })).toBe('unavailable');
    expect(await reason(json({ sections: 'não é lista' }))).toBe('unavailable');
    expect(await reason(picker(['ACME-1']), { status: 401 })).toBe('invalid_credential');
    expect(await reason(picker(['ACME-1']), json({ issues: 'não é lista' }))).toBe('unavailable');
  });
});

describe('ler um ticket', () => {
  it('devolve título, status, responsável e endereço', async () => {
    const { provider, calls } = fakeJira(() => json(issue('ACME-12')));
    const ticket = await provider.getTicket(CONNECTION, 'ACME-12');
    expect(ticket).toEqual({
      key: 'ACME-12',
      title: 'Título de ACME-12',
      status: 'Em teste',
      assignee: 'Alex Souza',
      url: 'https://acme.atlassian.net/browse/ACME-12',
    });
    expect(calls[0]!.url).toBe(
      'https://acme.atlassian.net/rest/api/3/issue/ACME-12?fields=summary%2Cstatus%2Cassignee',
    );
  });

  it('404: nulo (não existe ou o token não enxerga)', async () => {
    const { provider } = fakeJira(() => ({ status: 404 }));
    expect(await provider.getTicket(CONNECTION, 'ACME-99')).toBeNull();
  });

  it('chave fora do formato nunca vai para o caminho', async () => {
    const { provider, calls } = fakeJira(() => json(issue('X-1')));
    for (const key of ['../myself', 'ACME-1/../../x', 'acme 1', 'ACME-', '']) {
      expect(await provider.getTicket(CONNECTION, key)).toBeNull();
    }
    expect(calls).toHaveLength(0);
  });

  it('401 e falhas lançam', async () => {
    const reason = async (status: number) =>
      fakeJira(() => ({ status }))
        .provider.getTicket(CONNECTION, 'ACME-1')
        .catch((e: ProviderError) => e.reason);
    expect(await reason(401)).toBe('invalid_credential');
    expect(await reason(503)).toBe('unavailable');
  });
});

describe('listar status', () => {
  const statuses = [
    {
      name: 'Task',
      statuses: [{ name: 'A fazer' }, { name: 'Em andamento' }, { name: 'Em teste' }],
    },
    { name: 'Bug', statuses: [{ name: 'A fazer' }, { name: 'Concluído' }, { name: '' }, {}] },
  ];

  it('nomes exatos, sem repetir, na ordem do Jira', async () => {
    const { provider, calls } = fakeJira(() => json(statuses));
    expect(await provider.listStatuses(CONNECTION, 'ACME')).toEqual([
      'A fazer',
      'Em andamento',
      'Em teste',
      'Concluído',
    ]);
    expect(calls[0]!.url).toBe('https://acme.atlassian.net/rest/api/3/project/ACME/statuses');
  });

  it('chave de projeto fora do formato nunca vai para o caminho', async () => {
    const { provider, calls } = fakeJira(() => json(statuses));
    await expect(provider.listStatuses(CONNECTION, '../x')).rejects.toBeInstanceOf(ProviderError);
    expect(calls).toHaveLength(0);
  });

  it('404: sem acesso ao projeto; formato inesperado: unavailable', async () => {
    const reason = async (answer: Partial<SafeResponse>) =>
      fakeJira(() => answer)
        .provider.listStatuses(CONNECTION, 'ACME')
        .catch((e: ProviderError) => e.reason);
    expect(await reason({ status: 404 })).toBe('no_access');
    expect(await reason(json({ nao: 'lista' }))).toBe('unavailable');
  });
});
