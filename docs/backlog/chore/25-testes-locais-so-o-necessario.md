# Chore 25 — Testes locais só o necessário

**Estado:** concluída ([PR #166](https://github.com/oabnerwilliam/dotenv/pull/166)) · **Branch:** `chore/testes-locais-so-o-necessario` · **Depende de:** chore 01 · **Spec:** nenhuma (processo) · **Tela:** nenhuma

Como quem entrega histórias, quero rodar localmente só os testes do que mudou e deixar o CI rodar tudo, para não gastar tempo e memória com a suíte inteira.

## Diagnóstico (medido em 2026-12-29)

| Causa | Efeito |
|---|---|
| `vitest run --changed` segue o grafo de imports, e `src/test/renderApp.tsx` importa o roteador e todas as telas | 261 de 262 fontes do web puxam 60 ou mais dos 119 arquivos de teste; a mediana é 70 |
| `jest --changedSince` segue o grafo, e `test/create-app.ts` importa o `AppModule` | Um service qualquer puxa de 43 a 44 dos 67 arquivos (todos ou quase todos os de integração) |
| `RUN_EVERYTHING`: `shared` (até um teste dele), qualquer `package.json`, `tsconfig*`, `*.config.*`, `nest-cli.json`, lockfile, Prisma, Supabase e apoio de teste | `pnpm test` inteiro |
| `E2E_EVERYTHING`: `e2e/support/`, `playwright.config.*`, apoio da API, `tsconfig.e2e.json` | Todos os e2e |
| `e2e/health.spec.ts` entra junto de qualquer spec; `docker/__tests__` roda com qualquer mudança no app | Pouco, mas além do necessário |
| `CLAUDE.md`: "`--all` … usar na dúvida" | Suíte inteira à mão |
| `.claude/agents/revisor.md` libera `pnpm test` e `test:e2e` | O revisor roda a suíte inteira |
| Memórias mandavam `pnpm -r run test` e "`--all` na dúvida" (corrigidas em 2026-12-29) | Suíte inteira à mão |
| Planos aprovados pedem `pnpm gates --all` (chore 21, onboarding 01 e 02) | Suíte inteira durante a história |
| Skills genéricas (`finishing-a-development-branch`, TDD) mandam rodar a suíte completa | Suíte inteira à mão |

À parte: `scripts/__tests__` (os testes do próprio recorte) não roda no CI.

## Decisões (2026-12-29)

- Unidade: testes da pasta de cada arquivo alterado, mais os testes alterados. Sem seguir imports.
- Integração da API: **lista explícita pasta → arquivos** no script.
- `shared`: os testes dele. Prisma e Supabase: `db` e `rls`. Configs e apoio de teste: nenhum teste extra, só aviso.
- e2e: specs passados e alterados. Só `--all` roda todos.
- `--all` só quando o usuário pedir. Um **hook que pergunta** cobre a suíte rodada à mão.

Decididos no plano (o usuário pode mudar):
- O `health` deixa de entrar sozinho nos e2e.
- "Pouca memória" é menos de **4 GiB livres**: o script define `VITEST_MAX_WORKERS=3`. O Jest já roda com `--runInBand`.
- `scripts/__tests__` entra no `pnpm test`, para o CI cobrir o recorte e o hook.

## O que deixa de ser coberto localmente (fica para o CI)

- Quem **consome** o que mudou: tela que usa um componente ou hook de outra pasta; API e web que usam o `shared` (o typecheck pega tipo, não comportamento).
- Pasta sem teste próprio: no web, `features/join`, `features/tickets` e `pages/public`. O `features/join` é testado por `pages/__tests__`, que não roda só por ele ter mudado.
- `apps/api/src/app.module.ts`, `app.setup.ts` e `main.ts`.
- Configs, lockfile, `e2e/support/`, `playwright.config.ts` e apoio de teste: quebra que só aparece ao rodar os testes.
- e2e não passado na linha de comando.

Custo provável: mais idas e voltas com o CI (~10 min cada) quando a mudança quebrar um consumidor.

## Hook: avaliação

`PreToolUse` em `Bash|PowerShell`, respondendo `permissionDecision: "ask"`. Pela [documentação de hooks](https://code.claude.com/docs/en/hooks), no modo auto isso vai para o pedido de confirmação e o hook também dispara em subagentes. A documentação não diz o que acontece em `bypassPermissions`.

Limites: lê o texto do comando, então não vê suíte chamada de dentro de um script nem com o nome montado em variável. Linha de heredoc que comece com `pnpm test` gera uma pergunta à toa. O CI não passa pelo hook.

## Review Focus

- **Seleção vazia:** `jest` ou `vitest run` sem arquivo rodam tudo. Lista vazia **não pode chamar o runner** (Tarefa 1).
- **Teste apagado ou renomeado:** o caminho antigo está no diff e não pode ir para o runner (Tarefa 1).
- **Pasta sem teste:** avisar, nunca passar em silêncio (Tarefa 1).
- **Teste de integração novo fora da lista:** o teste do script fica vermelho (Tarefa 1).
- **`pnpm test` citado em mensagem de commit ou em busca:** o hook fica calado (Tarefa 2).

## Plano de implementação

Na sessão principal, com TDD. Rodar só `pnpm gates:test` a cada passo (nenhum código de `apps/` muda).

### Tarefa 1 — Recorte por pasta

**Arquivos:** `scripts/lib/plan-gates.mjs`, `scripts/gates-changed.mjs`, `scripts/__tests__/plan-gates.test.mjs`, `package.json`.

**Interface:**

```
planGates({ changedFiles: string[], e2eSpecs: string[], all: boolean,
            testFiles: string[], freeMemory: number })
→ { lint: true, typecheck: true, build: true,
    unit: 'all' | { api: string[], web: string[], shared: string[] },
    docker: ('api' | 'web')[], infra: boolean, scripts: boolean,
    maxWorkers: 3 | null, e2e: 'all' | string[] | null, notes: string[] }
export const INTEGRATION_BY_FOLDER: Record<string, string[]>
```

`testFiles` são os testes que existem (`git ls-files --cached --others --exclude-standard`, filtrado por `existsSync`). Caminhos sempre a partir da raiz, com `/`.

**Regras:**
- Arquivo em `apps/{api,web}/src/` ou `packages/shared/src/`: entram os testes de `<pasta do arquivo>/__tests__/`. Arquivo dentro de um `__tests__/`: entra a pasta dele se for apoio, só ele se for teste.
- Arquivo em `apps/api/src/<pasta>/`: entram também os de `INTEGRATION_BY_FOLDER[<pasta>]`.
- `apps/api/test/*.int-spec.ts` alterado: entra.
- `apps/api/prisma/` e `supabase/`: entram `db` e `rls`.
- `shared` sempre inclui `packages/shared/src/__tests__/neutralidade.test.ts`.
- `docker` só quando `apps/<app>/docker/` muda. `infra` como hoje. `scripts` quando `scripts/` muda.
- `all` só vem da linha de comando: `unit` e `e2e` viram `'all'`.
- `notes`: uma linha por pasta alterada sem teste, e uma para config, apoio de teste ou apoio do e2e.
- Saem `RUN_EVERYTHING` e `E2E_EVERYTHING`.

**Lista pasta → integração** (os 44 arquivos; nomes sem `.int-spec.ts`):

| Pasta | Integração |
|---|---|
| `adapters` | connections, deploy-reader, import, tickets, pipeline-identity |
| `auth` | auth, identity, team-guard |
| `board` | board, board-perf |
| `common` | errors, auth |
| `connections` | connections, project-connections |
| `deploy-reader` | deploy-reader, feature-branch |
| `environments` | environments, environment-edit, reservations, blocks, use-environment, expiration, merge-release, ticket-sync, ticket-link |
| `events` | events |
| `health` | health |
| `history` | history |
| `import` | import |
| `join` | join-requests, received-invites |
| `me` | me, members-resilience |
| `members` | members, members-resilience |
| `merge-release` | merge-release, feature-branch |
| `pipeline-notice` | pipeline-notice, pipeline-identity, deploy-observations, reserved-deploy |
| `prisma` | db, rls |
| `project-services` | project-services, settings-locks |
| `projects` | projects, project-connections, project-repositories |
| `refresh` | refresh |
| `rules` | rules |
| `team` | team, team-leave |
| `tickets` | tickets, ticket-link, ticket-reading, ticket-sync |

**Testes** (reescrever `plan-gates.test.mjs`; `testFiles` é uma lista fictícia):

- [x] Escrever e ver falhar:
  - fonte do web → só os testes da pasta (`features/board/Card.tsx` não traz `pages/__tests__`);
  - subpasta (`features/environment/inline/x.tsx`) não traz os da pasta de cima;
  - teste alterado entra sozinho; apoio dentro de `__tests__/` traz a pasta;
  - teste apagado (no diff, fora de `testFiles`) não aparece;
  - `apps/api/src/environments/x.ts` → os seis de integração da tabela;
  - `shared/src/board.ts` → os testes do `shared`, com `api` e `web` vazios;
  - `schema.prisma` e `supabase/config.toml` → `db` e `rls`;
  - `package.json`, `vite.config.ts`, `apps/web/src/test/setup.ts`, `e2e/support/db.ts` → listas de `api` e `web` vazias, `e2e: null`, uma nota cada;
  - pasta sem teste → nota com o nome dela;
  - sem mudanças → `shared` só com a neutralidade;
  - `--all` → `unit: 'all'`, `e2e: 'all'`;
  - specs passados e alterados, sem o `health` e sem repetir;
  - `freeMemory` de 3 GiB → `maxWorkers: 3`; de 6 GiB → `null`;
  - contra o repositório real: todo `apps/api/test/*.int-spec.ts` está em `INTEGRATION_BY_FOLDER` e todo nome da lista existe.
- [x] Implementar `planGates` até passar.
- [x] Em `gates-changed.mjs`: montar `testFiles`, passar `os.freemem()`, definir `VITEST_MAX_WORKERS`; chamar `jest --runInBand --runTestsByPath <arquivos>` e `vitest run <arquivos>` **só com lista não vazia**; imprimir `notes` no fim.
- [x] Acrescentar `"scripts/__tests__/*.test.mjs"` ao `node --test` do script `test` da raiz.
- [x] `pnpm gates` na própria branch: conferir que roda só `gates:test`, neutralidade, lint, typecheck e build.
- [x] Commit `chore: portões locais rodam só os testes das pastas alteradas`.

### Tarefa 2 — Hook contra suíte completa à mão

**Arquivos:** criar `scripts/lib/suite-guard.mjs`, `scripts/__tests__/suite-guard.test.mjs`, `.claude/hooks/suite-guard.mjs`; modificar `.claude/settings.json`.

**Interface:** `suiteReason(command: string): string | null`. O hook lê o JSON do stdin e, com motivo, imprime `{ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason } }`. Sem motivo ou com entrada ilegível, sai com 0 sem imprimir.

**Como decide:** ignora o que está entre aspas, separa em `&&`, `||`, `;`, `|` e quebra de linha, e só olha trechos que começam por `pnpm`, `npm`, `npx`, `node`, `vitest`, `jest` ou `playwright`.

- [x] Escrever e ver falhar:
  - **pergunta:** `pnpm test`; `pnpm -r --workspace-concurrency=1 run test`; `pnpm --filter @env/web test`; `pnpm codegen && pnpm test`; `pnpm test:e2e`; `pnpm exec playwright test`; `pnpm exec vitest run`; `vitest run --changed origin/main`; `vitest run src/`; `jest --runInBand`; `jest --changedSince=origin/main`; `pnpm gates --all`; `node scripts/gates-changed.mjs --all`;
  - **calado:** `pnpm gates`; `pnpm gates e2e/board.spec.ts`; `pnpm gates:test`; `pnpm exec vitest run src/lib/__tests__/x.test.ts`; `vitest run src\lib\__tests__\x.test.ts`; `vitest run src/features/board/`; `jest --runInBand test/board.int-spec.ts`; `pnpm test:e2e e2e/board.spec.ts`; `git commit -m "roda pnpm test no CI"`; `grep -r "pnpm test" docs`; `pnpm lint`.
- [x] Implementar `suiteReason` e o hook.
- [x] Registrar em `.claude/settings.json`: `PreToolUse`, matcher `Bash|PowerShell`, `command: "node"`, `args: ["${CLAUDE_PROJECT_DIR}/.claude/hooks/suite-guard.mjs"]`.
- [x] Conferir numa sessão nova, no modo auto: `pnpm test` abre a pergunta; negar.
- [x] Commit `chore: hook pede confirmação para a suíte completa`.

### Tarefa 3 — Processo e planos

- [x] `CLAUDE.md`: fluxo (passos 1, 4 e 5) e seção "Portões", com o texto aprovado pelo usuário.
- [x] `.claude/agents/revisor.md`: o revisor roda `lint`, `typecheck` e arquivos de teste específicos, nunca a suíte.
- [x] Trocar `pnpm gates --all` por `pnpm gates <specs da área>` em `chore/21`, `onboarding/01` e `onboarding/02`.
- [x] Memória `portoes-locais-recortados.md`: tirar o contorno do "enquanto o script não seguir essa regra".
- [x] Estado desta chore e índices do backlog.
- [x] Commit `docs: local roda só o necessário; o CI roda tudo`.

## Fora de escopo

Mudar o CI (além de o `pnpm test` passar a incluir `scripts/__tests__`), dividir o `renderApp` para encurtar o grafo, paralelizar testes.
