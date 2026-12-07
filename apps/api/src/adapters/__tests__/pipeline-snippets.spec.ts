import { INGEST_TOKEN_PATTERN, pipelineSnippetSchema } from '@env/shared';
import { buildPipelineSnippets } from '../pipeline-snippets';

const BASE = 'https://env.acme.example';
const ENDPOINT = `${BASE}/ingest/deploys`;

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
