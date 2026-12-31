# Arq 04 — `pipeline-notice` e `connections` no padrão

**Estado:** concluída ([PR #176](https://github.com/oabnerwilliam/dotenv/pull/176); plano escrito na sessão autônoma pedida em 2026-12-31) · **Branch:** `chore/arq-04-pipeline-notice-connections` · **Depende de:** arq 03 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**A história:** como quem mantém o web, quero `features/pipeline-notice` e `features/connections` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

**Abordagem:** a área `connections` primeiro (o `pipeline-notice` usa o `useConnections` dela), depois o `pipeline-notice`; por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports e o lugar do arquivo.

## Restrições globais

As da [arq 01](01-padrao-e-board.md), com os ajustes da [arq 02](02-environment-actions.md): arrow em `const`; um componente por arquivo; `ui/` (tela principal) e `components/`; funções, constantes e tipos em `utils/`; hooks em `hooks/`, um por arquivo; hook só no componente complexo, devolvendo dados e funções; `useCallback` e `useMemo` nos hooks; nos testes só mudam imports e o lugar; os comentários que explicam o porquê vão junto.

## Decisões do plano

- **Telas principais** (as que a rota abre): `ConnectionsPage`, `PipelineNoticePanel` e `ConnectionReadingsPanel` vão para `ui/`. O resto vai para `components/`.
- Componentes declarados dentro de outro arquivo ganham arquivo e nome próprios: `Row` → `ConnectionRow`; `ReadingBody` → `CodeReadingBody`; `TicketBody` → `TicketReadingBody`; `Available` → `AuthorizedRepositories`; `AddForm` → `AddRepositoryForm`; `Observation` → `ObservationRow`; `ListSkeleton` → `NoticeListSkeleton`. `ConnectionsStates.tsx` vira três arquivos.
- `CodeReadingTab`, `CodeReadingBody`, `TicketReadingTab` e `TicketReadingBody` só repassam um hook de dados: não ganham hook em volta.
- `ConnectionPicker` e `ConnectionShortcut` decidem o que mostrar a partir da consulta: ganham hook.
- O hook do componente `RefreshReading` se chama `useRefreshReadingButton`, porque `useRefreshReading` já é o hook que faz o pedido.
- `ConnectionRow` passa a receber `canManage`, `onEdit` e `onRemove`, no lugar do objeto `manage` montado no JSX.
- Os dois `REASON_TEXT` viram `DEPLOY_REASON_TEXT` e `TICKET_REASON_TEXT`.
- `DATA_FIELD`, `isStale` e `byName` de `connections` continuam próprios da área, mesmo com parecidos em `settings`: juntar não é desta história.

## Arquivos

```
features/connections/
  ui/            ConnectionsPage (+ __tests__/)
  components/    ConnectionRow, ConnectionModal, RemoveConnectionModal, ConnectionState,
                 ConnectionsLoading, ConnectionsError, ConnectionsStale
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
features/pipeline-notice/
  ui/            PipelineNoticePanel, ConnectionReadingsPanel (+ __tests__/ com os seis testes)
  components/    os outros componentes
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
```

Fora das áreas, muda só o caminho do import: `app/router.tsx`, `test/renderApp.tsx`, `projects/ProjectConnectionsFields.tsx` e `team/TeamOverviewPage.tsx`.

## Pendências e outras histórias

- Nenhuma linha de `pendencias.md` toca nestas duas áreas.
- A chore [21](../chore/21-credencial-em-dois-campos.md) e a onboarding [01](../onboarding/01-textos-e-dicas.md) vêm depois na fila: os caminhos citados nos planos delas são atualizados aqui.

## Casos de borda

Nada muda para quem usa: instalação própria e nomes de marca ficam como estão. O que o refactor pode quebrar, e quem cobre:

| Caso | Comportamento esperado | Teste |
|---|---|---|
| Membro (não admin) | sem ações de criar, editar, remover, gerar token ou autorizar | `ConnectionsPage`, `PipelineNoticePanel`, `RepositoriesSection` |
| Admin perde o papel com o modal aberto | o modal fecha e não volta | `ConnectionsPage` |
| Falha ao carregar ou atualizar | faixa com "Tentar de novo"; o foco não se perde | `ConnectionsPage`, `PipelineNoticePanel`, `RecentDeploys`, as duas abas |
| Clique duplo em "Gerar token", "Autorizar" ou "Atualizar agora" | um pedido só | `PipelineNoticePanel`, `RepositoriesSection`, abas |
| Página de deploys além do fim, ou URL inválida | a URL passa a dizer a página mostrada | `RecentDeploys` |
| Instalação própria (conexão com endereço base) | sem "Escolher da conexão" no aviso sem token | `RepositoriesSection` |
| Link direto e recarregar na aba "Tarefas" | volta para a mesma aba | `ConnectionReadingsPanel` |
| Visão geral da equipe e Projeto (usam `useConnections`) | iguais | testes de `team` e `projects`, no CI |

## Pontos de atenção na revisão

1. **`useNoticeList`.** O ajuste de estado durante o desenho e o efeito que corrige a página continuam na mesma ordem.
2. **`useNoticeBody`.** `focusTarget` lê as referências só na hora de focar.
3. **Um envio por vez.** As travas por `useRef` continuam sendo referência, não estado.
4. **Recarregamento rápido do Vite:** nenhum `.tsx` exporta outra coisa que não componente.

---

### Tarefa 1: `connections`

- [x] Rodar os testes das duas áreas antes de mexer (ponto de partida verde).
- [x] `eslint.config.mjs`: as duas pastas em `WEB_PATTERN_FILES`; ver o lint falhar.
- [x] `utils/`, `hooks/`, `components/`, `ui/`; teste em `ui/__tests__/`; ajustar os importadores.
- [x] Testes e `typecheck` verdes. Commit: `chore: conexões no padrão de arquitetura`

### Tarefa 2: `pipeline-notice`

- [x] `utils/`, `hooks/`, `components/`, `ui/`; os seis testes em `ui/__tests__/`; ajustar os importadores.
- [x] Testes, `typecheck` e `lint` verdes. Commit: `chore: aviso do pipeline no padrão de arquitetura`

### Tarefa 3: documentos

- [x] Planos da chore 21 e da onboarding 01 (caminhos) e o índice da trilha.
- [x] Commit: `docs: caminhos das conexões e do aviso do pipeline`

### Fechamento

- [x] `pnpm gates e2e/connections.spec.ts e2e/pipeline-notice.spec.ts e2e/ticket-reading.spec.ts e2e/deploy-apply.spec.ts`
- [x] No navegador, desktop e 375px, só com teclado: criar, testar, editar e remover uma conexão; gerar e trocar o token; autorizar e remover um repositório; trocar de aba e de página nos deploys; link direto e recarregar.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog e merge.
