# Chore 04 — Trecho do GitHub Actions com a action v2 (só a base do .env)

**Estado:** concluída · **Branch:** `chore/04-action-v2-base` · **Depende de:** chore 03 · **Tela:** alterada (texto do trecho no painel Aviso do pipeline)

A action `oabnerwilliam/dotenv-actions/notify-deploy` saiu na **v2** (2026-12-07): a entrada `url` passa a ser só a **base** do .env (a action acrescenta `/ingest/deploys`), e, sem `url`, vale a variável de ambiente `ENV_API_URL`. A v1 recebia o endereço completo e continua publicada, mas o painel deve citar a v2.

## Contexto

- Design: `docs/superpowers/specs/2026-12-07-action-aviso-pipeline-design.md`. Plano da action: `docs/superpowers/plans/2026-12-07-action-aviso-pipeline.md`.
- Descoberta que molda o texto do trecho: o GitHub **não permite `vars` em action composite**. A variável do repositório ou da organização só chega à action se o workflow a repassar (`env: ENV_API_URL: ${{ vars.ENV_API_URL }}`). O trecho não pode prometer que ela "funciona sozinha".
- Só o trecho `github_actions` muda. GitLab, Bitbucket e Azure seguem com `curl` e o endereço completo.
- A marca "GitHub" continua só em `apps/api/src/adapters/` (varredura de neutralidade); nenhum comentário novo fora dali cita a marca.

## Plano de implementação

### Tarefa 1 — Trecho com a base e `@v2` [back]
- [x] `apps/api/src/adapters/__tests__/pipeline-snippets.spec.ts` (deve falhar antes): `buildPipelineSnippets(endpoint, base)`; o trecho do GitHub é o bloco inteiro com `uses: ...notify-deploy@v2` e `url: '<base>'` (sem `/ingest/deploys`); nenhum `curl`, `jq` nem token; base estranha (`$(x)`, `#`, `: `, aspa simples) entre aspas YAML; os trechos de `curl` seguem com o endereço completo.
- [x] `apps/api/src/adapters/pipeline-snippets.ts`: assinatura `buildPipelineSnippets(endpoint: string, base: string)`; comentário no trecho dizendo que, com `ENV_API_URL` definida no workflow, o `url:` pode sair.
- [x] `apps/api/src/pipeline-notice/pipeline-notice.service.ts`: separar `base` (de `PUBLIC_API_URL` ou da requisição) de `endpoint` (`base + INGEST_PATH`) e passar os dois ao gerador. O contrato `PipelineNoticeView` não muda.
- [x] `apps/api/test/pipeline-notice.int-spec.ts`: o trecho do GitHub contém a base; os demais, o endereço completo.
- [x] Commit `feat(api): trecho do GitHub Actions usa a action v2 com a base do .env`.

### Tarefa 2 — e2e e documentos
- [x] `e2e/pipeline-notice.spec.ts`: o trecho mostrado primeiro (GitHub) contém a base, e não mais o endereço completo.
- [x] Nota na história `fase-2/05-aviso-do-pipeline.md`; ajustar a pendência do `http://` atrás de proxy em `pendencias.md` (a action v2 também recusa `http://` fora de localhost; a base vem de `PUBLIC_API_URL`).

### Tarefa 3 — Fechar
- [x] `pnpm gates --all` (rodou lint, typecheck, shared, API, e2e e build; os testes do `web` estouraram a memória da máquina local, mesmo sozinhos, e ficam para o CI: o diff não toca `apps/web`). A varredura de neutralidade e os demais testes de `packages/shared` leem arquivos da API; o recorte por diff não os enxerga).
- [x] Painel no navegador, desktop e 375px (containers `dotenv-api` e `dotenv-ui` parados para o e2e).
- [x] Revisor, PR com comentário de pareceres, CI verde, merge com squash; marcar `**Estado:** concluída`.

## Fora do escopo

- Endereço oficial embutido na action: não existe domínio até a infra em VPS; quando existir, entra como último recurso.
- Mudar a API de ingestão, o token ou os trechos das outras plataformas.

## Resultado

Feito como planejado. O revisor aprovou, sem bloqueantes nem importantes. Sugestões: o comentário do trecho agora mostra como repassar a variável (`ENV_API_URL: ${{ vars.ENV_API_URL }}`), porque o GitHub não permite `vars` em action composite; a frase duplicada desta história foi limpa; e `PUBLIC_API_URL` aceitar `?` e `#` (que a action recusa) foi registrado na pendência da história 12. Os testes do `web` não rodaram localmente (memória) e ficaram para o CI.
