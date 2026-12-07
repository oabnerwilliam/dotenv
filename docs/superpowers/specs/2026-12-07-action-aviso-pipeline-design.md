# Action pública do GitHub para o aviso do pipeline — design curto

**Estado:** aprovado (nome do repositório definido pelo usuário em 2026-12-07) · **Data:** 2026-12-07

## Intenção

Hoje o admin cola no pipeline um bloco de `curl` + `jq` (gerado em `apps/api/src/adapters/pipeline-snippets.ts`) para avisar o .env a cada deploy (`POST /ingest/deploys`). O objetivo é **distribuir para outras empresas** uma action pública, usada com `uses:`, que faça essa chamada. Assim cada empresa usa uma versão mantida por nós e não edita o pipeline a cada correção.

## Não objetivos

- Não muda a API (`/ingest/deploys`), o token nem o formato do corpo.
- Não cobre GitLab, Bitbucket nem Azure: seguem com o trecho de `curl`.
- Não suporta runner Windows na primeira versão.
- Não publica no Marketplace agora (o repositório fica pronto para isso).

## Abordagens consideradas

| Abordagem | Resultado |
|---|---|
| **A. Composite (shell: curl + jq)** | **Escolhida.** Sem build, sem dependências, auditável em ~30 linhas. Exige runner Linux ou macOS. |
| B. JavaScript (Node + `dist/`) | Roda em qualquer sistema, mas exige build e `dist/` commitado, que é difícil de auditar. Não compensa para um único POST. |
| C. Docker | Lento e só Linux. Descartada. |

## Design

**Onde mora:** repositório público novo `oabnerwilliam/dotenv-actions`, que poderá reunir mais actions no futuro. Cada action fica numa pasta própria; esta é `notify-deploy/` (com `action.yml`), ao lado de `README.md` e `LICENSE` na raiz. Uso: `uses: oabnerwilliam/dotenv-actions/notify-deploy@v1`. Decisão minha: as tags (`v1`) valem para o repositório inteiro, não por action.

**Entradas:**

| Entrada | Obrigatória | Padrão |
|---|---|---|
| `url` | sim | — (endereço completo de `/ingest/deploys`) |
| `token` | sim | — |
| `environment` | sim | — |
| `service` | sim | — |
| `branch` | não | `GITHUB_REF_NAME` |
| `commit` | não | `GITHUB_SHA` |
| `fail-on-error` | não | `true` |

**Comportamento:**
- O token é mascarado com `::add-mask::` e passado ao shell por variável de ambiente. Nunca vai na linha de comando, no log nem em `set -x`.
- Todas as entradas chegam ao shell por `env:`, nunca interpoladas em `run:`, para evitar injeção de comando por branch ou nome com caracteres especiais.
- O corpo JSON sai do `jq -n --arg`, que escapa o texto, como no trecho atual.
- `curl --fail --silent --show-error --max-time 15 --retry 3`: o mesmo do trecho atual, com retentativa.
- Falha (API fora do ar, token inválido): o passo fica vermelho. Com `fail-on-error: false`, vira um `::warning::` e o passo termina verde.
- Versão: tags `v1.0.0` e a tag móvel `v1`.

**Neste repositório (dotenv):** o trecho "GitHub Actions" em `pipeline-snippets.ts` passa a usar a action (`uses: oabnerwilliam/dotenv-actions/notify-deploy@v1` com `with:`), e o teste do trecho é atualizado. Os trechos de GitLab, Bitbucket e Azure ficam como estão. A marca "GitHub" continua só em `apps/api/src/adapters/`.

## Fica para quem constrói

- Texto do README, em pt-BR com exemplo mínimo e um exemplo com `fail-on-error: false`.
- Teste da action (por exemplo um workflow no próprio repo da action, apontando para um servidor local falso).
- Ordem: primeiro a action no repo novo com a tag `v1`; depois, uma história neste repo para trocar o trecho (o trecho não pode citar uma action que ainda não existe).
