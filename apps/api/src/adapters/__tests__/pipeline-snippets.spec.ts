import { INGEST_TOKEN_PATTERN, pipelineSnippetSchema } from '@env/shared';
import { buildPipelineSnippets } from '../pipeline-snippets';

const ENDPOINT = 'https://api.acme.example/ingest/deploys';

describe('trechos do aviso do pipeline', () => {
  const snippets = buildPipelineSnippets(ENDPOINT);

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

  const withCurl = buildPipelineSnippets(ENDPOINT).filter((snippet) => snippet.id !== 'github_actions');

  it.each(withCurl.map((snippet) => [snippet.label, snippet.code]))(
    '%s chama o endereço, usa o segredo do pipeline e nunca um token de verdade',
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

  it('o GitHub Actions usa a action pública, sem curl, e o segredo do pipeline', () => {
    const code = snippets.find((snippet) => snippet.id === 'github_actions')?.code ?? '';
    // O bloco inteiro, para as chaves ficarem sob `with:` e a indentação não mudar sem aviso.
    expect(code).toBe(
      [
        '# No fim do job de deploy. Cadastre o segredo ENV_INGEST_TOKEN no repositório.',
        '# A branch e o commit saem do próprio workflow.',
        '- name: Avisar o .env',
        '  if: success()',
        '  uses: oabnerwilliam/dotenv-actions/notify-deploy@v1',
        '  with:',
        `    url: '${ENDPOINT}'`,
        '    token: ${{ secrets.ENV_INGEST_TOKEN }}',
        '    environment: NOME_DO_AMBIENTE',
        '    service: NOME_DO_SERVICO',
      ].join('\n'),
    );
    expect(code).toContain('uses: oabnerwilliam/dotenv-actions/notify-deploy@v1');
    expect(code).toContain(`url: '${ENDPOINT}'`);
    expect(code).toContain('token: ${{ secrets.ENV_INGEST_TOKEN }}');
    expect(code).toContain('environment: NOME_DO_AMBIENTE');
    expect(code).toContain('service: NOME_DO_SERVICO');
    expect(code).not.toContain('curl');
    expect(code).not.toContain('jq');
    expect(code).not.toMatch(/envp_[A-Za-z0-9_-]{43}/);
    expect(INGEST_TOKEN_PATTERN.test(code)).toBe(false);
  });

  it('o endereço entra sem ser reinterpretado', () => {
    const odd = 'https://api.acme.example/ingest/deploys?a=$(x)';
    for (const snippet of buildPipelineSnippets(odd)) {
      // Entre aspas simples, nem o shell nem o YAML expandem `$(...)`.
      expect(snippet.code).toContain(`'${odd}'`);
    }
  });
});

describe('aspa simples no endereço', () => {
  it('fecha e reabre o texto, como o shell espera', () => {
    const snippets = buildPipelineSnippets("https://api.acme.example/a'b");
    const gitlab = snippets.find((snippet) => snippet.id === 'gitlab_ci');
    expect(gitlab?.code).toContain(String.raw`'https://api.acme.example/a'\''b'`);
  });

  it('no YAML do GitHub Actions, `#` e `: ` no endereço ficam dentro do texto entre aspas', () => {
    const odd = 'https://api.acme.example/a: b #c';
    const github = buildPipelineSnippets(odd).find((snippet) => snippet.id === 'github_actions');
    expect(github?.code).toContain(`    url: '${odd}'`);
  });

  it('no YAML do GitHub Actions, a aspa simples é dobrada', () => {
    const snippets = buildPipelineSnippets("https://api.acme.example/a'b");
    const github = snippets.find((snippet) => snippet.id === 'github_actions');
    expect(github?.code).toContain("url: 'https://api.acme.example/a''b'");
  });
});
