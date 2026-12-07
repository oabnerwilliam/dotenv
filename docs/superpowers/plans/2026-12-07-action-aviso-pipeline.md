# Action `notify-deploy` — plano de implementação

> **Para quem executa:** use superpowers:subagent-driven-development ou superpowers:executing-plans. Os passos usam checkbox (`- [ ]`). Neste projeto a sessão principal implementa (CLAUDE.md); só o `revisor` é subagente.

**Objetivo:** publicar a action `oabnerwilliam/dotenv-actions/notify-deploy@v1`, que avisa o .env de um deploy (`POST /ingest/deploys`), e depois trocar o trecho "GitHub Actions" do painel para usá-la.

**Arquitetura:** composite action. O `action.yml` só repassa as entradas por `env:` a um script `notify.sh`, que valida, monta o JSON com `jq` e chama o `curl`. A lógica fica no script para ser testada sem o GitHub, contra um servidor local falso.

**Stack:** bash, `curl`, `jq`, `shellcheck`, Node 22 (só o servidor falso dos testes). Sem dependências npm.

**Spec:** `docs/superpowers/specs/2026-12-07-action-aviso-pipeline-design.md`

## Duas entregas, em ordem

1. **Repositório novo `dotenv-actions`** (Tarefas 1 a 4), pasta irmã `d:\ABNER\dotenv-actions`. Termina com a tag `v1.0.0` e a móvel `v1`.
2. **Repositório `dotenv`** (Tarefa 5), história/PR própria. Só começa depois que `v1` existir, porque o trecho não pode citar uma action inexistente.

**Git:** o hook `git-guard` bloqueia commit e push fora da allowlist, e o `dotenv-actions` não está nela. Nos passos "Commit" do repo novo, a sessão **sugere** os arquivos e a mensagem e o usuário commita. Se o guard bloquear algo, parar e avisar. Criar o repo no GitHub, o push e as tags também são do usuário (conta `oabnerwilliam`).

## Restrições globais

- Repositório **público**: nada de segredo, token real ou nome real de empresa. Exemplos com Acme.
- Commits em Conventional Commits, em português, sem `Co-Authored-By` e sem menção a Claude.
- Código do shell sem `set -x`; o token nunca vai na linha de comando (`ps` mostra argumentos).
- As entradas nunca são interpoladas em `run:` (`${{ inputs.x }}` dentro do script é injeção de comando). Só por `env:`.
- Interface e mensagens de erro em pt-BR.
- Runner Linux ou macOS (bash, curl e jq já vêm no `ubuntu-latest`). Windows fora do escopo.
- Contrato da API (não mudar): `POST` com `Authorization: Bearer <token>` e corpo `{environment, service, branch, commit?}`; `commit` vazio é aceito.

## Foco da revisão

Entradas e condições que o design não detalha e que mais provavelmente quebram. Cada linha tem seu teste na tarefa dona.

1. Branch ou serviço com aspas, `$(x)`, crase, barra invertida, acento ou quebra de linha: o JSON sai válido e nada é executado (Tarefa 1).
2. Entrada obrigatória vazia ou ausente: erro claro em pt-BR antes de qualquer rede, sem imprimir o token (Tarefa 1).
3. `url` em `http://` que não seja `localhost` ou `127.0.0.1`: recusada, porque o token iria em texto puro (Tarefa 1).
4. API responde 401, 500 ou demora: com `fail-on-error` ligado o passo falha; desligado, vira `::warning::` e sai com 0. O token não aparece no log em nenhum dos dois (Tarefa 2).
5. `fail-on-error` com valor estranho (`False`, `no`, vazio): só `false`, sem diferenciar caixa, desliga; qualquer outro valor mantém ligado, o lado seguro (Tarefa 2).

## Mapa de arquivos (repo `dotenv-actions`)

| Arquivo | Responsabilidade |
|---|---|
| `notify-deploy/notify.sh` | Toda a lógica: validar, montar o JSON, chamar, tratar falha |
| `notify-deploy/action.yml` | Declara entradas, mascara o token e chama o script com `env:` |
| `notify-deploy/README.md` | Uso, entradas, exemplos, aviso sobre fixar por SHA |
| `test/fake-server.mjs` | Servidor HTTP falso: grava a requisição em arquivo, responde o status pedido |
| `test/notify-deploy.test.sh` | Testes do script contra o servidor falso |
| `.github/workflows/ci.yml` | `shellcheck`, testes e um job que usa a action de verdade (`uses: ./notify-deploy`) |
| `README.md`, `LICENSE` | Visão do repositório e licença (MIT) |

---

### Tarefa 1: `notify.sh` valida entradas e monta o JSON

**Arquivos:**
- Criar: `notify-deploy/notify.sh`, `test/fake-server.mjs`, `test/notify-deploy.test.sh`

**Interfaces:**
- Consome: variáveis de ambiente `ENV_URL`, `ENV_TOKEN`, `ENV_ENVIRONMENT`, `ENV_SERVICE`, `ENV_BRANCH`, `ENV_COMMIT`, `ENV_FAIL_ON_ERROR`.
- Produz: `notify.sh` sem argumentos; sai com 0 (aviso aceito ou falha tolerada) ou 1 (falha); mensagens em stderr com prefixo `::error::` ou `::warning::`. O servidor falso: `node test/fake-server.mjs <porta> <status> <arquivo-de-saída>` grava em `<arquivo>` uma linha JSON `{method, path, authorization, body}` por requisição.

- [ ] **Passo 1: escrever `test/fake-server.mjs` e o arcabouço de `test/notify-deploy.test.sh`.** O teste sobe o servidor numa porta livre, roda `notify.sh` com variáveis de ambiente controladas e compara. Funções `run_notify` e `assert_eq`/`assert_contains`; sai com 1 se alguma falhar.
- [ ] **Passo 2: escrever os testes que devem falhar** (o script ainda não existe):
  - `corpo_tem_os_campos`: com entradas válidas, o servidor recebe `POST` em `/ingest/deploys`, `authorization == "Bearer envp_TESTE"` e corpo `{environment, service, branch, commit}` com os valores.
  - `commit_vazio_sai_sem_o_campo`: com `ENV_COMMIT=""`, o corpo não tem `commit`.
  - `branch_estranha_vira_json_valido`: `ENV_BRANCH` igual a `feat/a"b$(touch /tmp/pwned)\`x\ç` e, em outro caso, `a` + quebra de linha + `b`. O servidor recebe JSON que o `jq` consegue ler, com o texto idêntico, e o arquivo `/tmp/pwned` **não** existe.
  - `faltando_entrada_obrigatoria`: para cada uma de `ENV_URL`, `ENV_TOKEN`, `ENV_ENVIRONMENT`, `ENV_SERVICE` vazia, sai com 1, stderr cita o nome da entrada em pt-BR, o servidor não recebe nada e stderr não contém o token.
  - `url_http_remota_recusada`: `http://api.acme.example/ingest/deploys` sai com 1 sem rede e com mensagem sobre usar `https://`; `http://127.0.0.1:<porta>` e `http://localhost:<porta>` são aceitas.
- [ ] **Passo 3: rodar `bash test/notify-deploy.test.sh`; esperado: tudo FALHA** (script inexistente).
- [ ] **Passo 4: implementar `notify-deploy/notify.sh`.**
  - `set -euo pipefail`, nunca `set -x`.
  - Valida as quatro obrigatórias (`: "${VAR:?mensagem}"` não serve, pois a mensagem precisa ser nossa e em pt-BR; usar uma função `exige NOME`).
  - Valida a URL: começa com `https://`, ou com `http://localhost` ou `http://127.0.0.1` seguido de `:` ou `/`.
  - JSON: `jq -n --arg environment ... --arg service ... --arg branch ... --arg commit ... '$ARGS.named | if .commit == "" then del(.commit) else . end'`.
  - O token vai ao `curl` por configuração em stdin, não por `-H`: `printf 'header = "Authorization: Bearer %s"\n' "$ENV_TOKEN" | curl -K - ...`. Assim ele não aparece nos argumentos do processo.
  - `curl --fail --silent --show-error --max-time 15 --retry 3 -X POST -H "Content-Type: application/json" --data @- "$ENV_URL"`; como o corpo e a configuração disputam o stdin, gravar o corpo num arquivo temporário (`mktemp`, apagado por `trap ... EXIT`) e usar `--data @arquivo`.
- [ ] **Passo 5: rodar os testes; esperado: todos PASSAM.**
- [ ] **Passo 6: Commit sugerido** (`notify-deploy/notify.sh`, `test/`): `feat: script de aviso de deploy com validação das entradas`.

### Tarefa 2: tratamento de falha e `fail-on-error`

**Arquivos:**
- Modificar: `notify-deploy/notify.sh`, `test/notify-deploy.test.sh`

**Interfaces:**
- Consome: `ENV_FAIL_ON_ERROR` (texto; padrão tratado como ligado quando vazio ou ausente).
- Produz: com falha de rede ou HTTP não 2xx, `::error::` + código 1 (ligado) ou `::warning::` + código 0 (desligado).

- [ ] **Passo 1: escrever os testes que devem falhar:**
  - `resposta_401_ligado_falha`: servidor responde 401, `ENV_FAIL_ON_ERROR=true` → sai com 1, stderr começa com `::error::`.
  - `resposta_500_desligado_avisa`: 500 com `ENV_FAIL_ON_ERROR=false` → sai com 0, stderr tem `::warning::`.
  - `sem_servidor_desligado_avisa`: porta sem ninguém ouvindo, `false` → sai com 0 (usar `--retry-connrefused` não é necessário; o teste deve terminar em menos de 20 s).
  - `valores_estranhos_mantem_ligado`: com `False`, `FALSE` → desliga (sai 0); com `no`, `0`, `` (vazio) e `talvez` → mantém ligado (sai 1 diante de um 500).
  - `token_nunca_no_log`: nos casos de 401, 500 e conexão recusada, nem stdout nem stderr contêm `envp_TESTE`.
- [ ] **Passo 2: rodar; esperado: os novos FALHAM.**
- [ ] **Passo 3: implementar** a decisão num único ponto (`falha "mensagem"`), que lê `ENV_FAIL_ON_ERROR` (minúsculas; só `false` desliga) e escolhe `::warning::`/`exit 0` ou `::error::`/`exit 1`. A mensagem de falha traz o status HTTP (via `--write-out`) e **não** repete o corpo da resposta nem a configuração do curl.
- [ ] **Passo 4: rodar; esperado: tudo PASSA.**
- [ ] **Passo 5: Commit sugerido:** `feat: falha do aviso configurável com fail-on-error`.

### Tarefa 3: `action.yml` e CI do repositório

**Arquivos:**
- Criar: `notify-deploy/action.yml`, `.github/workflows/ci.yml`

**Interfaces:**
- Consome: `notify.sh` da Tarefa 1 e 2.
- Produz: a action com entradas `url`, `token`, `environment`, `service` (obrigatórias), `branch`, `commit` (padrões `${{ github.ref_name }}` e `${{ github.sha }}`) e `fail-on-error` (padrão `'true'`).

- [ ] **Passo 1: escrever `notify-deploy/action.yml`** como `runs: using: composite` com dois passos `shell: bash`: (1) `echo "::add-mask::$ENV_TOKEN"` com o token só em `env:`; (2) `run: "${{ github.action_path }}/notify.sh"` com todas as entradas em `env:` (`ENV_URL: ${{ inputs.url }}` etc.). Nenhuma entrada dentro de `run:`. Descrições em pt-BR; `name: Avisar o .env de um deploy`.
- [ ] **Passo 2: escrever `.github/workflows/ci.yml`** (`on: push` e `pull_request`, `permissions: contents: read`), com `actions/checkout` fixado por SHA de commit com comentário da versão (como o CI do `dotenv`), e dois jobs:
  - `testes`: `shellcheck notify-deploy/notify.sh test/notify-deploy.test.sh` e `bash test/notify-deploy.test.sh`.
  - `action`: sobe `node test/fake-server.mjs` em segundo plano e roda `uses: ./notify-deploy` com `url: http://127.0.0.1:<porta>/ingest/deploys`; depois confere no arquivo de saída que chegou o corpo esperado e que o log do job não contém o token de teste (o token de teste é um valor fixo, falso).
- [ ] **Passo 3: rodar `shellcheck` e os testes localmente** (`shellcheck` sem avisos; testes passam). O job `action` só se prova no GitHub: conferir `gh run watch` depois do push do usuário.
- [ ] **Passo 4: Commit sugerido:** `feat: action notify-deploy e CI do repositório`.

### Tarefa 4: README, licença e primeira versão

**Arquivos:**
- Criar: `README.md`, `notify-deploy/README.md`, `LICENSE` (MIT)

- [ ] **Passo 1: `notify-deploy/README.md`** em pt-BR: o que faz; exemplo mínimo; exemplo com `fail-on-error: 'false'`; tabela de entradas; requisito de runner Linux ou macOS; onde pegar o token e o endereço (painel "Aviso do pipeline" do .env); **recomendação de fixar a action por SHA de commit** em vez de `@v1` para quem exige isso; como o token é tratado (mascarado, fora da linha de comando).
  Exemplo mínimo:
  ```yaml
  - uses: oabnerwilliam/dotenv-actions/notify-deploy@v1
    with:
      url: https://api.acme.example/ingest/deploys
      token: ${{ secrets.ENV_INGEST_TOKEN }}
      environment: producao
      service: atlas-api
  ```
- [ ] **Passo 2: `README.md` da raiz** (lista de actions, hoje uma) e `LICENSE`.
- [ ] **Passo 3: conferir** que não há segredo nem nome real: `grep -rniE "envp_[A-Za-z0-9_-]{43}"` não acha nada (só o token de teste curto e falso).
- [ ] **Passo 4: Commit sugerido:** `docs: README, licença`. Depois o usuário faz o push, espera o CI ficar verde e cria as tags `v1.0.0` e `v1` (`git tag v1.0.0 && git tag -f v1 && git push origin v1.0.0 v1 -f` para a móvel) e a release no GitHub.

### Tarefa 5: trecho do painel usa a action (repo `dotenv`)

História própria em `docs/backlog/chore/`, com branch `feat/` ou `chore/`, e o fluxo normal do CLAUDE.md (portões, `revisor`, PR). **Só depois da tag `v1` existir e estar testada** numa execução real.

**Arquivos:**
- Modificar: `apps/api/src/adapters/pipeline-snippets.ts`, `apps/api/src/adapters/__tests__/pipeline-snippets.spec.ts`, `docs/backlog/fase-2/05-aviso-do-pipeline.md` (nota da mudança)

**Interfaces:**
- Consome: `buildPipelineSnippets(endpoint: string): PipelineSnippet[]` (assinatura inalterada).
- Produz: o trecho `github_actions` com `uses: oabnerwilliam/dotenv-actions/notify-deploy@v1` e `with:` (`url`, `token: ${{ secrets.ENV_INGEST_TOKEN }}`, `environment: NOME_DO_AMBIENTE`, `service: NOME_DO_SERVICO`). Os outros três trechos não mudam.

- [ ] **Passo 1: ajustar `pipeline-snippets.spec.ts` (deve falhar):**
  - o teste `it.each` genérico exige `jq -n` e `Authorization: Bearer` em todos; trocar para exigir isso só nos três trechos de `curl`, e no `github_actions` exigir `uses: oabnerwilliam/dotenv-actions/notify-deploy@v1`, `ENV_INGEST_TOKEN`, o endereço e nenhum `curl`;
  - o teste "o endereço entra sem ser reinterpretado" continua para os trechos de `curl`; para o `github_actions`, o endereço aparece dentro de `url:` entre aspas simples YAML (aspa simples dobrada: `'` vira `''`), e acrescentar o caso do endereço com `'`;
  - os testes de `id` e `label` seguem iguais.
- [ ] **Passo 2: rodar `pnpm --filter api test -- pipeline-snippets`; esperado: FALHA.**
- [ ] **Passo 3: implementar** a troca do bloco `github_actions` em `buildPipelineSnippets`, com uma função `yamlQuote(value: string): string` (aspas simples YAML) ao lado de `quote`. `curlLines` continua servindo os demais.
- [ ] **Passo 4: rodar de novo; esperado: PASSA.** Depois `pnpm gates e2e/pipeline-notice.spec.ts` (o e2e do painel confere o trecho na tela; ajustar se citar `curl` do GitHub).
- [ ] **Passo 5: com UI afetada** (texto do trecho no painel): conferir no navegador, desktop e 375px, e anexar screenshot em `test-results/homologacao/`.
- [ ] **Passo 6: revisor, PR, CI verde, merge com squash**, conforme CLAUDE.md.

---

## Autorrevisão

- **Cobertura do design:** entradas e padrões (T3), token mascarado e fora da linha de comando (T1, T3), entradas por `env:` (T3), JSON por `jq` (T1), `curl` com `--retry 3` (T1), `fail-on-error` (T2), tags `v1.0.0` e `v1` (T4), README pt-BR com os dois exemplos (T4), trecho do painel (T5), ordem repo novo e depois dotenv (cabeçalho). Sem lacuna.
- **Acréscimos meus ao design, para você conferir:** (1) o token vai ao `curl` por `-K -` em stdin, em vez de `-H`, para não aparecer em `ps`; (2) URL `http://` só vale para `localhost` e `127.0.0.1`; (3) a lógica fica em `notify.sh`, e o `action.yml` só repassa; (4) o campo `deployedAt` não é enviado (a API usa a hora do recebimento); (5) o README recomenda fixar por SHA.
- **Consistência:** nomes das variáveis `ENV_*` e dos arquivos iguais em todas as tarefas.
- **Proporção:** o plano descreve decisões e testes, sem copiar o corpo do script.
