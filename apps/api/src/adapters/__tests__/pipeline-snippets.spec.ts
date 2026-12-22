import { INGEST_TOKEN_PATTERN, pipelineSnippetSchema } from '@env/shared';
import { buildPipelineSnippets } from '../pipeline-snippets';

const BASE = 'https://env.acme.example';
const ENDPOINT = `${BASE}/ingest/deploys`;
const PROJECT = '3f2b8c1e-5d4a-4e7b-9c6d-1a2b3c4d5e6f';

const byId = (snippets: ReturnType<typeof buildPipelineSnippets>, id: string) =>
  snippets.find((snippet) => snippet.id === id)?.code ?? '';

describe('trechos do aviso do pipeline', () => {
  const snippets = buildPipelineSnippets(ENDPOINT, BASE);

  it('há um trecho para cada plataforma de pipeline prevista, com identificador único', () => {
    expect(snippets.map((snippet) => snippet.id)).toEqual([
      'github_actions',
      'gitlab_ci',
      'bitbucket_pipelines',
      'azure_pipelines',
    ]);
    expect(snippets.map((snippet) => snippet.label)).toEqual([
      'GitHub Actions',
      'GitLab CI',
      'Bitbucket Pipelines',
      'Azure Pipelines',
    ]);
    for (const snippet of snippets)
      expect(pipelineSnippetSchema.safeParse(snippet).success).toBe(true);
  });

  const withCurl = snippets.filter((snippet) => snippet.id !== 'github_actions');

  it.each(withCurl.map((snippet) => [snippet.label, snippet.code]))(
    '%s chama o endereço completo, usa o segredo do pipeline e nunca um token de verdade',
    (_label, code) => {
      expect(code).toContain(ENDPOINT);
      expect(code).toContain('ENV_INGEST_TOKEN');
      expect(code).toMatch(/Authorization: Bearer/);
      // O JSON é montado pelo `jq`: uma branch com aspas não quebra a chamada.
      expect(code).toContain('jq -n');
      expect(code).not.toMatch(/envp_[A-Za-z0-9_-]{43}/);
      expect(INGEST_TOKEN_PATTERN.test(code)).toBe(false);
    },
  );

  it('o GitHub Actions usa a action v2 com a base do .env, sem curl, e o segredo do pipeline', () => {
    const code = byId(snippets, 'github_actions');
    // O bloco inteiro, para as chaves ficarem sob `with:` e a indentação não mudar sem aviso.
    expect(code).toBe(
      [
        '# No fim do job de deploy. Cadastre o segredo ENV_INGEST_TOKEN no repositório.',
        '# A branch e o commit saem do próprio workflow.',
        '# Para não repetir o url, defina no env: do workflow (a variável do repositório não chega',
        '# sozinha): ENV_API_URL: ${{ vars.ENV_API_URL }} e tire a linha url.',
        '- name: Avisar o .env',
        '  if: success()',
        '  uses: oabnerwilliam/dotenv-actions/notify-deploy@v2',
        '  with:',
        `    url: '${BASE}'`,
        '    token: ${{ secrets.ENV_INGEST_TOKEN }}',
        '    environment: NOME_DO_AMBIENTE',
        '    service: NOME_DO_SERVICO',
      ].join('\n'),
    );
    // A action acrescenta o caminho do aviso: o trecho leva só a base.
    expect(code).not.toContain('/ingest/deploys');
    expect(code).not.toContain('curl');
    expect(code).not.toContain('jq');
    expect(code).not.toMatch(/envp_[A-Za-z0-9_-]{43}/);
    expect(INGEST_TOKEN_PATTERN.test(code)).toBe(false);
  });

  it('o endereço dos trechos de curl entra sem ser reinterpretado', () => {
    const odd = `${BASE}/ingest/deploys?a=$(x)`;
    for (const snippet of buildPipelineSnippets(odd, BASE).filter(
      (s) => s.id !== 'github_actions',
    )) {
      // Entre aspas simples, o shell não expande `$(...)`.
      expect(snippet.code).toContain(`'${odd}'`);
    }
  });

  describe('trecho do GitHub Actions sem segredo', () => {
    const withOidc = buildPipelineSnippets(ENDPOINT, BASE, { projectId: PROJECT });

    it('sem a identidade a lista é a de sempre, byte a byte', () => {
      expect(buildPipelineSnippets(ENDPOINT, BASE, undefined)).toEqual(snippets);
      expect(snippets).toHaveLength(4);
    });

    it('com a identidade entram dois trechos a mais, logo depois do GitHub Actions', () => {
      expect(withOidc.map((snippet) => snippet.id)).toEqual([
        'github_actions',
        'github_actions_oidc',
        'github_actions_oidc_minimo',
        'gitlab_ci',
        'bitbucket_pipelines',
        'azure_pipelines',
      ]);
      expect(withOidc.find((s) => s.id === 'github_actions_oidc')?.label).toBe(
        'GitHub Actions (sem segredo)',
      );
      expect(withOidc.find((s) => s.id === 'github_actions_oidc_minimo')?.label).toBe(
        'GitHub Actions (mínimo)',
      );
      // Os outros quatro não mudam.
      expect(withOidc.filter((s) => !s.id.startsWith('github_actions_oidc'))).toEqual(snippets);
      for (const snippet of withOidc)
        expect(pipelineSnippetSchema.safeParse(snippet).success).toBe(true);
    });

    it('pede a permissão do job, cita o projeto e a base, e não leva token nem curl', () => {
      const code = byId(withOidc, 'github_actions_oidc');

      expect(code).toContain('id-token: write');
      expect(code).toContain('contents: read');
      expect(code).toContain(`project: '${PROJECT}'`);
      expect(code).toContain(`url: '${BASE}'`);
      expect(code).toContain('notify-deploy@v2');
      // A entrada `token` não existe neste trecho (o `id-token` da permissão não conta).
      expect(code).not.toMatch(/^\s*token:/m);
      expect(code).not.toContain('secrets.');
      expect(code).not.toContain('curl');
      expect(code).not.toContain('ENV_INGEST_TOKEN');
    });

    it('explica que permissions do job substitui os padrões', () => {
      expect(byId(withOidc, 'github_actions_oidc')).toMatch(/substitui/);
    });
  });

  // O exemplo mínimo (ADR 0015): só o ambiente e o serviço. Vale para o repositório já confirmado
  // e para o .env oficial, e o próprio trecho diz isso.
  describe('trecho mínimo do GitHub Actions', () => {
    const code = () =>
      byId(
        buildPipelineSnippets(ENDPOINT, BASE, { projectId: PROJECT }),
        'github_actions_oidc_minimo',
      );

    it('leva só a permissão, a action e o ambiente e o serviço, sem url, project, token nem curl', () => {
      expect(code()).toContain('id-token: write');
      expect(code()).toContain('contents: read');
      expect(code()).toContain('notify-deploy@v2');
      expect(code()).toContain('environment: NOME_DO_AMBIENTE');
      expect(code()).toContain('service: NOME_DO_SERVICO');
      expect(code()).not.toMatch(/^\s*(url|project|token):/m);
      expect(code()).not.toContain(PROJECT);
      expect(code()).not.toContain(BASE);
      expect(code()).not.toContain('secrets.');
      expect(code()).not.toContain('curl');
    });

    it('diz quando vale: repositório confirmado e o .env oficial da action', () => {
      expect(code()).toMatch(/Confirmado/);
      expect(code()).toMatch(/oficial/);
      expect(code()).toMatch(/url/);
      expect(code()).toMatch(/substitui/);
    });

    it('é um trecho válido para o contrato', () => {
      expect(
        pipelineSnippetSchema.safeParse(
          buildPipelineSnippets(ENDPOINT, BASE, { projectId: PROJECT }).find(
            (snippet) => snippet.id === 'github_actions_oidc_minimo',
          ),
        ).success,
      ).toBe(true);
    });
  });
});

describe('a base no YAML do GitHub Actions', () => {
  const github = (base: string) =>
    byId(buildPipelineSnippets(`${base}/ingest/deploys`, base), 'github_actions');

  it('`$(...)`, `#` e `: ` ficam dentro do texto entre aspas', () => {
    for (const odd of ['https://env.acme.example/a: b #c', 'https://env.acme.example/$(x)']) {
      expect(github(odd)).toContain(`    url: '${odd}'`);
    }
  });

  it('a aspa simples é dobrada', () => {
    expect(github("https://env.acme.example/a'b")).toContain(
      "url: 'https://env.acme.example/a''b'",
    );
  });
});

describe('aspa simples no endereço dos trechos de curl', () => {
  it('fecha e reabre o texto, como o shell espera', () => {
    const odd = "https://env.acme.example/a'b";
    const gitlab = byId(buildPipelineSnippets(`${odd}/ingest/deploys`, odd), 'gitlab_ci');
    expect(gitlab).toContain(String.raw`'https://env.acme.example/a'\''b/ingest/deploys'`);
  });
});
