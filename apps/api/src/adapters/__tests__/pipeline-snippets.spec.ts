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

  it.each(buildPipelineSnippets(ENDPOINT).map((snippet) => [snippet.label, snippet.code]))(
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

  it('o endereço entra sem ser reinterpretado', () => {
    const odd = 'https://api.acme.example/ingest/deploys?a=$(x)';
    for (const snippet of buildPipelineSnippets(odd)) {
      // Entre aspas simples, o shell não expande `$(...)`.
      expect(snippet.code).toContain(`'${odd}'`);
    }
  });
});

describe('aspa simples no endereço', () => {
  it('fecha e reabre o texto, como o shell espera', () => {
    const [github] = buildPipelineSnippets("https://api.acme.example/a'b");
    expect(github?.code).toContain(String.raw`'https://api.acme.example/a'\''b'`);
  });
});
