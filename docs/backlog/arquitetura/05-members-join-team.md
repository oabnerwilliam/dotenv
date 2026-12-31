# Arq 05 — `members`, `join` e `team` no padrão

**Estado:** concluída ([PR #177](https://github.com/oabnerwilliam/dotenv/pull/177); plano escrito na sessão autônoma pedida em 2026-12-31) · **Branch:** `chore/arq-05-members-join-team` · **Depende de:** arq 04 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**A história:** como quem mantém o web, quero `features/members`, `features/join` e `features/team` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

**Abordagem:** `members` primeiro (as outras duas usam `useMembers` e os papéis dele), depois `join`, depois `team`; por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports e o lugar do arquivo.

## Restrições globais

As da [arq 01](01-padrao-e-board.md), com os ajustes da [arq 02](02-environment-actions.md): arrow em `const`; um componente por arquivo; `ui/` (tela principal) e `components/`; funções, constantes e tipos em `utils/`; hooks em `hooks/`, um por arquivo; hook só no componente complexo, devolvendo dados e funções; `useCallback` e `useMemo` nos hooks; nos testes só mudam imports e o lugar; os comentários que explicam o porquê vão junto.

## Decisões do plano

- **Telas principais** (as que a rota abre): `MembersPage` e `TeamOverviewPage` vão para `ui/`. `join` não tem `ui/`: a tela dele é a `pages/JoinTeamPage` (arq 07).
- Componentes declarados dentro de outro arquivo ganham arquivo e nome próprios: `InviteItem` → `ReceivedInviteItem`; `ResultItem` → `TeamResultItem`; `SkeletonPanel`, `MembersLoading`, `MembersError`, `MembersStale` (de `MembersStates.tsx`), `SummaryPanel`, `MembersSummary` e `ConnectionsSummary` um por arquivo.
- As linhas de `MemberList` e `JoinRequestList` calculavam o nome acessível dentro do `map`: viram os componentes `MemberRow` e `JoinRequestRow`, sobre o `Row`.
- `MemberList`, `InviteList` e `JoinRequestList` usam `useRescueFocus`, que tem ref e efeito: ganham hook.
- Os hooks dos componentes que já têm um hook de dados com o mesmo nome se chamam `useReceivedInvitesSection` e `useTeamSearchSection`.
- `MembersSummary` e `ConnectionsSummary` só repassam um hook de dados: não ganham hook em volta.

## Arquivos

```
features/members/
  ui/            MembersPage (+ __tests__/ com os quatro testes)
  components/    os modais, InviteForm, InviteList, JoinRequestList, JoinRequestRow, MemberList,
                 MemberRow, Row, MembersLoading, MembersError, MembersStale, SkeletonPanel
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
features/join/
  components/    PendingRequest, ReceivedInvites, ReceivedInviteItem, RequestBadge, TeamSearch,
                 TeamResultItem
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
features/team/
  ui/            TeamOverviewPage (+ __tests__/ com os dois testes)
  components/    SummaryPanel, MembersSummary, ConnectionsSummary, VisibilityPanel,
                 LeaveTeamPanel, LeaveTeamModal
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
```

Fora das áreas, muda só o caminho do import: `app/router.tsx`, `app/layout/TeamGroup.tsx`, `app/layout/SideNavFlyout.tsx`, `environment/hooks/useDetailsPanel.ts`, `pages/JoinTeamPage.tsx` e `test/renderApp.tsx`.

## Pendências e outras histórias

- Nenhuma linha de `pendencias.md` toca nestas três áreas (as duas de teste instável são da API).
- Nenhum plano ainda não executado cita os caminhos que mudam. `docs/design/docs/COMPONENTS.md` cita o `teamPages`: atualizar.

## Casos de borda

Nada muda para quem usa: instalação própria e nomes de marca ficam como estão. O que o refactor pode quebrar, e quem cobre:

| Caso | Comportamento esperado | Teste |
|---|---|---|
| Membro (não admin) | sem convite, pedidos nem ações nas linhas; chave da busca só de leitura | `MembersPage`, `JoinRequests`, `TeamSettings` |
| Admin perde o papel com o modal ou o formulário focado | o modal fecha e não volta; o foco vai à lista | `MemberActions` |
| Falha ao carregar ou atualizar | faixa com "Tentar de novo"; o foco não se perde | `MembersPage`, `JoinRequests`, `TeamOverviewPage`, `JoinTeamPage` |
| Clique duplo em convidar, aceitar, recusar, pedir ou cancelar | um pedido só | `InviteForm` (convidar) e `JoinTeamPage` (aceitar); os outros três têm trava por estado, igual à de antes (ver `pendencias.md`) |
| A linha some (cancelar, aprovar, aceitar) | o foco vai ao título da seção | `MemberActions`, `JoinRequests`, `JoinTeamPage` |
| Sair da equipe sendo o último admin, ou o único membro | o texto e o atalho certos no modal | `TeamSettings` |
| Muitas buscas (429) | aviso próprio, sem "Tentar de novo" | `JoinTeamPage` |
| Menu com pedidos esperando | o selo e o texto do leitor de tela iguais | `app/layout` |

## Pontos de atenção na revisão

1. **`useMembersPage`.** O ajuste de estado durante o desenho (fechar o modal de quem deixa de ser admin) e a ordem dos efeitos (perda do papel, depois o resgate do "Tentar de novo") continuam iguais.
2. **`useInviteForm`.** `sentEmail` e `sending` continuam refs, e a ordem `setFocus` antes de `reset` não muda.
3. **`formState`.** `errors` é lido durante o desenho e não é memoizado.
4. **Recarregamento rápido do Vite:** nenhum `.tsx` exporta outra coisa que não componente.

---

### Tarefa 1: `members`

- [x] Rodar os testes das áreas antes de mexer (ponto de partida verde).
- [x] `eslint.config.mjs`: as três pastas em `WEB_PATTERN_FILES`; ver o lint falhar.
- [x] `utils/`, `hooks/`, `components/`, `ui/`; testes em `ui/__tests__/`; ajustar os importadores.
- [x] Testes e `typecheck` verdes. Commit: `chore: membros no padrão de arquitetura`

### Tarefa 2: `join`

- [x] `utils/`, `hooks/`, `components/`; ajustar os importadores.
- [x] Testes de `pages/` e `app/layout/`, e `typecheck`, verdes. Commit: `chore: entrada em equipes no padrão de arquitetura`

### Tarefa 3: `team`

- [x] `utils/`, `hooks/`, `components/`, `ui/`; testes em `ui/__tests__/`; ajustar os importadores.
- [x] Testes, `typecheck` e `lint` verdes. Commit: `chore: equipe no padrão de arquitetura`

### Fechamento

- [x] `pnpm gates e2e/members.spec.ts e2e/join.spec.ts e2e/shell.spec.ts`
- [x] No navegador, desktop e 375px, só com teclado: convidar e cancelar; mudar papel e remover; aprovar e recusar pedido; aceitar e recusar convite; buscar, pedir e cancelar; ligar a busca e sair da equipe; link direto e recarregar.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog e merge.
