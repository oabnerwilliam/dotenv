// Trechos prontos para colar no pipeline da empresa, um por plataforma de pipeline (spec da fase
// 2, §5.3). Ficam aqui, e não no front, porque citam marcas: só os adaptadores podem (a varredura
// de `neutralidade.test.ts` ignora esta pasta). A API os serve na tela de Configurações.
//
// Nenhum trecho traz o token. Todos citam o segredo `ENV_INGEST_TOKEN`, que o admin cadastra no
// pipeline com o valor que o .env mostrou uma vez. O GitHub Actions usa a action pública
// `notify-deploy`; as demais plataformas chamam o `curl`, e o JSON sai do `jq`, que escapa aspas e
// barras: uma branch com caracteres estranhos não quebra a chamada.
import type { PipelineSnippet } from '@env/shared';

// Os valores que o admin troca. Maiúsculas e sublinhados para saltarem à vista.
const ENVIRONMENT = 'NOME_DO_AMBIENTE';
const SERVICE = 'NOME_DO_SERVICO';

// O endereço vai entre aspas simples: o shell não expande nada dentro delas. Uma aspa simples no
// endereço (que a API não gera) fecharia e reabriria o texto.
const quote = (value: string) => `'${value.replaceAll("'", String.raw`'\''`)}'`;

// Texto YAML entre aspas simples: nada dentro é expandido, e a aspa simples se escreve dobrada.
const yamlQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;

// A action pública do GitHub Actions (repositório `dotenv-actions`). A tag `v2` acompanha as
// correções compatíveis. Na v2 a entrada `url` é só a base do .env: a action acrescenta o caminho
// do aviso. A v1 pedia o endereço completo.
const GITHUB_ACTION = 'oabnerwilliam/dotenv-actions/notify-deploy@v2';

// O comando do `curl`, igual nas plataformas sem action; só mudam as variáveis de branch e commit.
function curlLines(endpoint: string, branch: string, commit: string, indent: string): string {
  // Cada linha termina em barra invertida: o comando continua na linha seguinte.
  const continued = ' \\';
  const lines = [
    'curl --fail --silent --show-error --max-time 15 -X POST ' + quote(endpoint) + continued,
    '  -H "Authorization: Bearer $ENV_INGEST_TOKEN"' + continued,
    '  -H "Content-Type: application/json"' + continued,
    '  -d "$(jq -n --arg environment ' + ENVIRONMENT + ' --arg service ' + SERVICE + continued,
    '    --arg branch "' + branch + '" --arg commit "' + commit + `" '$ARGS.named')"`,
  ];
  return lines.map((line) => indent + line).join('\n');
}

// O trecho sem segredo do GitHub Actions: a action prova de qual repositório vem pela identidade do
// job (OIDC), sem token. O projeto vai no `project:` porque o repositório pode estar autorizado em
// mais de um projeto; é o identificador que o painel mostra.
function githubActionsOidc(base: string, projectId: string): PipelineSnippet {
  return {
    id: 'github_actions_oidc',
    label: 'GitHub Actions (sem segredo)',
    language: 'yaml',
    code: [
      '# No job de deploy. Antes, autorize este repositório em "Repositórios autorizados", aqui no painel.',
      '# `permissions` do job substitui os padrões: `id-token: write` deixa o job pedir a identidade',
      '# e `contents: read` é o que o checkout precisa. Não vale em PR de fork.',
      'permissions:',
      '  id-token: write',
      '  contents: read',
      'steps:',
      '  # ... os passos do deploy',
      '  - name: Avisar o .env',
      '    if: success()',
      `    uses: ${GITHUB_ACTION}`,
      '    with:',
      `      url: ${yamlQuote(base)}`,
      `      project: ${yamlQuote(projectId)}`,
      `      environment: ${ENVIRONMENT}`,
      `      service: ${SERVICE}`,
    ].join('\n'),
  };
}

// O exemplo mínimo do GitHub Actions (ADR 0015): só o ambiente e o serviço. A action traz o endereço
// oficial do .env embutido, e a API dispensa o projeto de um repositório já confirmado, então o
// workflow não leva `url` nem `project`. O comentário diz quando isso vale, porque fora dessas
// condições o aviso é recusado (401).
function githubActionsOidcMinimal(): PipelineSnippet {
  return {
    id: 'github_actions_oidc_minimo',
    label: 'GitHub Actions (mínimo)',
    language: 'yaml',
    code: [
      '# No job de deploy. Basta isto quando:',
      '#  1. o repositório já aparece como "Confirmado" em "Repositórios autorizados", aqui no painel',
      '#     (o primeiro aviso é o do trecho "sem segredo", acima, com o project), e só neste projeto; e',
      '#  2. este é o .env oficial, que a action usa quando não há url.',
      '# Para outro .env, ou se o repositório está em mais de um projeto, use o trecho acima, com url e',
      '# project.',
      '# `permissions` do job substitui os padrões: `id-token: write` deixa o job pedir a identidade',
      '# e `contents: read` é o que o checkout precisa. Não vale em PR de fork.',
      'permissions:',
      '  id-token: write',
      '  contents: read',
      'steps:',
      '  # ... os passos do deploy',
      '  - name: Avisar o .env',
      '    if: success()',
      `    uses: ${GITHUB_ACTION}`,
      '    with:',
      `      environment: ${ENVIRONMENT}`,
      `      service: ${SERVICE}`,
    ].join('\n'),
  };
}

/**
 * `endpoint` é o endereço completo do aviso (os trechos de `curl`); `base` é o mesmo endereço sem o
 * caminho (a action do GitHub Actions o acrescenta sozinha). Com `oidc`, entram o trecho sem segredo
 * e o exemplo mínimo (a API só o passa quando a identidade do job está disponível).
 */
export function buildPipelineSnippets(
  endpoint: string,
  base: string,
  oidc?: { projectId: string },
): PipelineSnippet[] {
  const snippets = [
    {
      id: 'github_actions',
      label: 'GitHub Actions',
      language: 'yaml',
      code: [
        '# No fim do job de deploy. Cadastre o segredo ENV_INGEST_TOKEN no repositório.',
        '# A branch e o commit saem do próprio workflow.',
        '# Para não repetir o url, defina no env: do workflow (a variável do repositório não chega',
        '# sozinha): ENV_API_URL: ${{ vars.ENV_API_URL }} e tire a linha url.',
        '- name: Avisar o .env',
        '  if: success()',
        `  uses: ${GITHUB_ACTION}`,
        '  with:',
        `    url: ${yamlQuote(base)}`,
        '    token: ${{ secrets.ENV_INGEST_TOKEN }}',
        `    environment: ${ENVIRONMENT}`,
        `    service: ${SERVICE}`,
      ].join('\n'),
    },
    {
      id: 'gitlab_ci',
      label: 'GitLab CI',
      language: 'yaml',
      code: [
        '# Depois do job de deploy. Cadastre a variável ENV_INGEST_TOKEN (mascarada) no projeto.',
        'avisar-env:',
        '  stage: .post',
        '  image: alpine:3',
        '  script:',
        '    - apk add --no-cache curl jq',
        '    - |',
        curlLines(endpoint, '$CI_COMMIT_REF_NAME', '$CI_COMMIT_SHA', '      '),
      ].join('\n'),
    },
    {
      id: 'bitbucket_pipelines',
      label: 'Bitbucket Pipelines',
      language: 'yaml',
      code: [
        '# Depois do passo de deploy. Cadastre a variável segura ENV_INGEST_TOKEN no repositório.',
        '- step:',
        '    name: Avisar o .env',
        '    script:',
        '      - apt-get update && apt-get install -y jq',
        '      - |',
        curlLines(endpoint, '$BITBUCKET_BRANCH', '$BITBUCKET_COMMIT', '        '),
      ].join('\n'),
    },
    {
      id: 'azure_pipelines',
      label: 'Azure Pipelines',
      language: 'yaml',
      code: [
        '# No fim do job de deploy. Cadastre a variável secreta ENV_INGEST_TOKEN no pipeline.',
        '- bash: |',
        curlLines(endpoint, '${BUILD_SOURCEBRANCH#refs/heads/}', '$(Build.SourceVersion)', '    '),
        '  displayName: Avisar o .env',
        '  env:',
        '    ENV_INGEST_TOKEN: $(ENV_INGEST_TOKEN)',
      ].join('\n'),
    },
  ];
  if (!oidc) return snippets;
  // Logo depois do trecho do GitHub Actions com token.
  const [github, ...rest] = snippets;
  return github
    ? [github, githubActionsOidc(base, oidc.projectId), githubActionsOidcMinimal(), ...rest]
    : snippets;
}
