# Chore 01 — Portões locais recortados

**Estado:** concluída · **Branch:** `chore/portoes-locais` · **Spec:** nenhuma (processo) · **Tela:** nenhuma

Como quem entrega histórias, quero rodar localmente só o que a mudança afeta e deixar o CI fazer o restante, para gastar menos tempo antes de subir o PR sem perder a garantia do merge.

## Contexto (medido no PR #54)
O CI leva ~10 min: lint + typecheck ~35 s, `pnpm test` ~3 min, e2e ~5 min, build ~25 s, o resto é preparação. Os dois passos caros são testes.

## Decisões (2026-12-06)
- Lint, typecheck e build rodam **completos** (baratos).
- Unidade e integração rodam **só nos módulos afetados**; se `packages/shared` mudou, rodam tudo (API e web consomem o shared pelo `dist`, que o recorte não enxerga).
- e2e roda **só os specs passados** na linha de comando, mais `e2e/health.spec.ts`. Sem specs passados, o script avisa e não roda e2e (specs não importam código da API, então `--only-changed` não serviria).
- `--all` volta ao comportamento atual (para config, migração ou dependência).
- O CI continua o portão final: `gh pr checks --watch` e, se falhar, `gh run view --log-failed`. Merge só com CI verde.

## Plano de implementação

### Tarefa 1 — Script `scripts/gates-changed.mjs` e `pnpm gates`
**Interface:** `pnpm gates [--all] [e2e/<spec>.spec.ts ...]`. Base de comparação: `origin/main` (o script roda `git fetch origin main` antes e falha com mensagem clara se não existir).
**Lógica pura em `scripts/lib/plan-gates.mjs`:** `planGates({ changedFiles, e2eSpecs, all }) → { lint: true, typecheck: true, build: true, unit: 'all' | { api: boolean, web: boolean }, e2e: string[] | null }`:
- `all` ou qualquer arquivo em `packages/shared/`, `pnpm-lock.yaml`, `package.json`, `tsconfig*`, `eslint.config.*`, `apps/api/prisma/` ou `supabase/` → `unit: 'all'`;
- senão `api`/`web` verdadeiros se há mudança em `apps/api/` / `apps/web/`;
- `e2e` = specs passados + `e2e/health.spec.ts`, ou `null` quando nenhum foi passado (e não é `--all`); com `--all`, todos os e2e.
**Execução:** um comando por vez, parando no primeiro vermelho: `pnpm lint`, `pnpm typecheck`, depois unidade (`jest --runInBand --changedSince=origin/main` na API; `vitest run --changed origin/main` no web; `pnpm test` quando `all`), e2e (`pnpm exec playwright test <specs>`), `pnpm build`. Imprime no fim o que rodou e o que ficou para o CI.
- [ ] Teste em `scripts/__tests__/plan-gates.test.mjs` (runner: `node --test`): só web; só API; shared mudou → tudo; lockfile → tudo; `--all`; specs passados + health; sem specs → `e2e: null`; sem mudanças → só lint, typecheck, build.
- [ ] Script `gates` no `package.json` raiz e `node --test scripts/__tests__` no `lint`? Não: rodar o teste só em `pnpm gates:test` (sem passar pelo CI, YAGNI).
- [ ] Rodar `pnpm gates` na própria branch e conferir o plano impresso.
- [ ] Commit `chore: portões locais recortados pelo diff`.

### Tarefa 2 — Processo no CLAUDE.md
- [ ] Reescrever a seção "Portões" e o passo 5 do fluxo: `pnpm gates` local; e2e só dos specs da história; push; `gh pr checks --watch`; `gh run view --log-failed` se falhar; "nunca merge com CI vermelho". Manter os cinco comandos completos como referência do CI.
- [ ] Memória `portoes-locais-recortados.md` + linha em `MEMORY.md`.
- [ ] Commit `docs: fluxo de portões locais recortados`.

## Fora de escopo
Cache de build, paralelizar o CI, remover a execução duplicada do push na `main`.

## Parecer do revisor (2026-12-06)
Sem bloqueantes. Corrigidos no PR: specs de e2e alterados entram sozinhos; apoio do e2e (`e2e/support`, `playwright.config.ts`, `apps/api/test/support`) roda todos os e2e; configs em qualquer pasta (`tsconfig*`, `*.config.*`, `nest-cli.json`, `pnpm-workspace.yaml`, setup do web) rodam tudo; `git diff --no-renames`; queda para a `origin/main` local sem rede; barras `\` normalizadas e spec inexistente recusado. Fica registrado: o `vitest --changed` com `setupFiles` alterado é coberto pela regra de `apps/web/src/test/`.
