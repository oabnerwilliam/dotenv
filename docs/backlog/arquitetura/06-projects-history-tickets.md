# Arq 06 — `projects`, `history` e `tickets` no padrão

**Estado:** concluída ([PR #178](https://github.com/oabnerwilliam/dotenv/pull/178); plano aprovado em 2026-12-31) · **Branch:** `chore/arq-06-projects-history-tickets` · **Depende de:** arq 05 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**A história:** como quem mantém o web, quero `features/projects`, `features/history` e `features/tickets` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

**Abordagem:** `projects` primeiro (as outras duas usam `useProject`), depois `history`, depois `tickets`; por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports e o lugar do arquivo (uma exceção, em "Decisões do plano").

## Restrições globais

As da [arq 01](01-padrao-e-board.md), com os ajustes da [arq 02](02-environment-actions.md): arrow em `const`; um componente por arquivo; `ui/` (tela principal) e `components/`; funções, constantes e tipos em `utils/`; hooks em `hooks/`, um por arquivo; hook só no componente complexo, devolvendo dados e funções; `useCallback` e `useMemo` nos hooks; nos testes só mudam imports e o lugar; os comentários que explicam o porquê vão junto.

## Decisões do plano

- **Telas principais** (as que a rota abre): `ProjectPanel` e `HistoryPage` vão para `ui/`. `ProjectScope` também está numa rota, mas é o provider do contexto, não uma tela: vai para `components/`. `tickets` não tem tela nem componente.
- **Contexto** (spec): o objeto em `projects/utils/context.ts`, o provider em `components/ProjectScope.tsx` e `useProject` em `hooks/useProject.ts`. O `vi.mock` de `useFieldSave.test.tsx` passa a apontar para o hook.
- **`eventText` vira o componente `<EventText event={…} />`**, com `ChangeText`, `ChangeList`, `Mono` e `Verb` em arquivos próprios. O `eventText.test.tsx` chama a função: o auxiliar `text` dele passa a desenhar o componente. É a única linha de teste que muda além de imports; nenhuma asserção muda.
- `HistoryPage`: `Body` vira `HistoryBody` e `HistoryLoading` ganha arquivo. `HistoryBody` não tem estado, consulta nem efeito próprios (recebe o resultado pronto): não ganha hook. O agrupamento por dia continua calculado a cada desenho, para "Hoje" e "Ontem" acompanharem a meia-noite.
- `HistoryFilters` tem consulta (`useEnvironments`): ganha `useHistoryFilters`.
- `useHistory`: `events` é uma lista derivada e passa a `useMemo`.
- `useTicketSearch`: o cálculo do `status` vai para `utils/functions.ts`.

## Arquivos

```
features/projects/
  ui/            ProjectPanel
  components/    ProjectScope, ProjectNotFound, ProjectCreateModal, ProjectRenameModal,
                 ProjectArchiveModal, ProjectConnectionsFields, ProjectsLoading, ProjectsError,
                 ProjectsStale (+ __tests__/ com os cinco testes)
  hooks/         useProject, useProjectScope, useProjects, useCurrentProject, useProjectsCache,
                 useCreateProject, useRenameProject, useArchiveProject, useProjectConnectionsCache,
                 useProjectConnections, useSaveProjectConnections e um por componente complexo
                 (useProjectPanel, useProjectNotFound, useProjectCreateModal,
                 useProjectRenameModal, useProjectArchiveModal, useProjectConnectionsFields)
  utils/         context.ts, functions.ts, constants.ts, types.ts
features/history/
  ui/            HistoryPage (+ __tests__/)
  components/    HistoryFilters, HistoryRow, HistoryBody, HistoryLoading, EventText, ChangeText,
                 ChangeList, Mono, Verb (+ __tests__/EventText.test.tsx)
  hooks/         useHistory, useHistoryPage, useHistoryFilters
  utils/         functions.ts (+ __tests__/groupByDay.test.ts), constants.ts, types.ts
features/tickets/
  hooks/         useTicketSearch
  utils/         functions.ts, constants.ts, types.ts
```

Fora das três áreas muda só o caminho do import: `app/router.tsx`, `app/layout/AppShell.tsx`, `app/layout/ProjectSelect.tsx`, `components/env/TicketField.tsx`, `lib/urlState.ts`, `pages/HomePage.tsx`, `test/renderApp.tsx` e os hooks e componentes de `actions`, `board`, `environment`, `pipeline-notice` e `settings` que usam `useProject` ou `useProjectConnections`.

## Pendências e outras histórias

- Nenhuma linha de `pendencias.md` é movida para cá. A dos resgates de foco cita `ProjectNotFound`, mas o gatilho dela (o foco voltar a se perder) não aconteceu, e esta história não muda comportamento. O caminho não é citado nela.
- A [onboarding 01](../onboarding/01-textos-e-dicas.md), ainda não executada, cita `features/projects/ProjectPanel.tsx`: atualizar para `ui/`.
- `docs/design/docs` não cita nenhum dos arquivos.

## Casos de borda

Nada muda para quem usa: instalação própria e nomes de marca ficam como estão. O que o refactor pode quebrar, e quem cobre:

| Caso | Comportamento esperado | Teste |
|---|---|---|
| Membro (não admin) | conexões só de leitura, com "Só admins escolhem." | `ProjectConnectionsFields` |
| Projeto inexistente, ou arquivado por outra pessoa | "Projeto não encontrado"; o foco vai ao título só se tinha ido junto | `ProjectScope` |
| Trocar de projeto | a página é recriada; nada aberto passa de um para o outro | `ProjectScope` |
| Falha ao carregar ou atualizar (projetos, histórico, conexões) | a mesma faixa ou o mesmo texto, com "Tentar de novo" | `ProjectScope`, `HistoryPage`, `ProjectConnectionsFields` |
| Falha ao carregar mais eventos | os eventos ficam, com faixa própria | `HistoryPage` |
| Clique ou Enter duplo em criar, renomear ou arquivar | um pedido só | os três testes de modal |
| Fechar o modal, ou sair da tela, com o pedido no ar | não leva nem fecha o que a pessoa abriu depois | os modais de criar, renomear e arquivar |
| Plataforma sem busca de tickets | o campo vira texto simples e não envia mais | `ticketInline`, `ticket` (de `actions`) |

## Pontos de atenção na revisão

1. **Ajustes durante o desenho.** `shown` (`ProjectScope`) e `noSearch` (tickets) continuam iguais, dentro dos hooks.
2. **Refs.** `locked`, `dismissed`, `created` e `onScreen` continuam refs, com a mesma ordem.
3. **`formState`.** `errors` é lido durante o desenho e não é memoizado.
4. **Caches.** `useProjectsCache` e `useProjectConnectionsCache` gravam e invalidam as mesmas chaves, na mesma ordem.
5. **Recarregamento rápido do Vite:** nenhum `.tsx` exporta outra coisa que não componente.

---

### Tarefa 1: `projects`

- [x] Rodar os testes das três áreas, `ticketInline` e `ticket` antes de mexer (ponto de partida verde).
- [x] `eslint.config.mjs`: as três pastas em `WEB_PATTERN_FILES`; ver o lint falhar.
- [x] `utils/`, `hooks/`, `components/`, `ui/`; testes em `components/__tests__/`; ajustar os importadores.
- [x] Testes e `typecheck` verdes. Commit: `chore: projetos no padrão de arquitetura`

### Tarefa 2: `history`

- [x] `utils/`, `hooks/`, `components/`, `ui/`; testes nas `__tests__/` novas; ajustar os importadores.
- [x] Testes e `typecheck` verdes. Commit: `chore: histórico no padrão de arquitetura`

### Tarefa 3: `tickets`

- [x] `utils/`, `hooks/`; ajustar o `TicketField`.
- [x] `ticketInline`, `ticket`, `typecheck` e `lint` verdes. Commit: `chore: busca de tickets no padrão de arquitetura`

### Fechamento

- [x] `pnpm gates e2e/projects.spec.ts e2e/history.spec.ts e2e/ticket-search.spec.ts`
- [x] No navegador, desktop e 375px, só com teclado: criar, renomear e arquivar projeto; escolher conexões; abrir um projeto inexistente; filtrar o histórico, carregar mais e limpar filtros; buscar um ticket; link direto e recarregar.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog (README, onboarding 01) e merge.
