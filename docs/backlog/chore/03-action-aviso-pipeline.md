# Chore 03 — Trecho do GitHub Actions usa a action `notify-deploy`

**Estado:** concluída · **Branch:** `chore/03-action-aviso-pipeline` · **Depende de:** fase 2, história 05 · **Tela:** alterada (texto do trecho no painel Aviso do pipeline)

Como admin que usa GitHub Actions, quero que o painel me mostre o trecho com a action pública `oabnerwilliam/dotenv-actions/notify-deploy@v1`, e não um bloco de `curl` + `jq`, para colar menos texto e receber as correções da action sem editar o pipeline.

## Contexto

- Spec: `docs/superpowers/specs/2026-12-07-action-aviso-pipeline-design.md`
- Plano geral (Tarefas 1 a 4 já entregues no repositório `oabnerwilliam/dotenv-actions`, tag `v1`; esta história é a Tarefa 5): `docs/superpowers/plans/2026-12-07-action-aviso-pipeline.md`
- Só o trecho `github_actions` muda. GitLab, Bitbucket e Azure seguem com `curl`.
- A marca "GitHub" continua só em `apps/api/src/adapters/` (varredura de neutralidade).

## Plano de implementação

### Tarefa 1 — Trecho `github_actions` usa a action [back]
- [x] Em `apps/api/src/adapters/__tests__/pipeline-snippets.spec.ts` (deve falhar antes):
  - o teste genérico (`it.each`) exige `jq -n` e `Authorization: Bearer` só nos três trechos de `curl`;
  - o `github_actions` exige `uses: oabnerwilliam/dotenv-actions/notify-deploy@v1`, `ENV_INGEST_TOKEN`, o endereço, as entradas `url`, `token`, `environment`, `service` e **nenhum** `curl`; nunca um token de verdade;
  - endereço estranho (`?a=$(x)`) e com aspa simples: no YAML, o valor de `url` vai entre aspas simples, com a aspa dobrada (`'` vira `''`); não pode ser reinterpretado.
- [x] Em `apps/api/src/adapters/pipeline-snippets.ts`: o bloco `github_actions` passa a ser o passo com `uses:` e `with:`; função `yamlQuote(value: string): string` ao lado de `quote`; `curlLines` segue servindo os outros trechos. Assinatura de `buildPipelineSnippets` inalterada.
- [x] Atualizar o comentário do arquivo (o GitHub deixa de usar `curlLines`).
- [x] Commit `feat(api): trecho do GitHub Actions usa a action notify-deploy`.

### Tarefa 2 — Conferir o painel e os testes que citam o trecho [front/e2e]
- [x] Procurar em `apps/web` e `e2e/` testes que esperem `curl`, `jq` ou `Authorization` no trecho do GitHub e ajustar ao novo texto. Sem mudança de código no `web`. (Nada precisou mudar: os testes do `web` usam trechos falsos e o e2e só confere `ENV_INGEST_TOKEN` e o endereço.)
- [x] Anotar a mudança em `docs/backlog/fase-2/05-aviso-do-pipeline.md` (uma linha na seção de resultado).

### Tarefa 3 — Fechar
- [x] `pnpm gates` com `e2e/pipeline-notice.spec.ts`.
- [x] Conferir o painel no navegador (desktop e 375px): trecho do GitHub com texto longo na linha do `url:` sem estourar a largura (rolagem no bloco de código), botão Copiar copia o trecho novo. Screenshots em `test-results/homologacao/`.
- [x] Revisor, PR com comentário de pareceres, CI verde, merge com squash.
- [x] Marcar `**Estado:** concluída`.

## Fora do escopo

- Outras plataformas de pipeline (GitLab, Bitbucket, Azure) e publicação no Marketplace.
- Mudar a API de ingestão ou o token.

## Resultado

Feito como planejado. O revisor aprovou na primeira passada (1 importante, 3 sugestões) e na segunda. O importante (endereço `http://` atrás de proxy faz a action recusar) ficou documentado em `.env.example` e `env.ts` e registrado em `pendencias.md` para a história 12. Descartado: em evento de pull request, `github.ref_name` vale `N/merge`; deploy em PR é caso raro e o comentário do trecho vale para push de branch ou tag.
