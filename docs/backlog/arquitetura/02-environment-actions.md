# Arq 02 — `environment` e `actions` no padrão, e as pastas `ui/` e `components/`

**Estado:** concluída ([PR #174](https://github.com/oabnerwilliam/dotenv/pull/174), plano aprovado em 2026-12-30) · **Branch:** `chore/arq-02-environment-actions` · **Depende de:** arq 01 (revisão do piloto feita pelo usuário em 2026-12-30) · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**A história:** como quem mantém o web, quero `features/environment` (inclui `inline/`) e `features/actions` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

**Abordagem:** primeiro os portões (eles precisam achar os testes nas pastas novas); depois o `board` muda de lugar; então `actions` e `environment`, das folhas para o modal; por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports e o lugar do arquivo.

## O que a revisão do piloto mudou no padrão (usuário, 2026-12-30)

- O hook pode devolver um retorno grande.
- Componentes sozinhos em arquivos pequenos são normais, mas organizados. Em cada pasta de `features/`:

```
features/<área>/
  ui/            a tela principal (BoardPage, EnvModal); só quando a área tem uma
  components/    os outros componentes
  hooks/  utils/ como antes
```

- `environment`: os componentes da edição no lugar ficam em `components/inline/`; os hooks e o apoio deles vão para `hooks/` e `utils/` da área.
- `actions` não tem tela principal: fica sem `ui/`.
- O teste continua na `__tests__/` da pasta do arquivo (`ui/__tests__/`, `components/__tests__/`, `components/inline/__tests__/`).
- Vale para `features/`. `pages/`, `app/` e `components/` (a pasta de `src`) não mudam por causa disto.

## Restrições globais

As da [arq 01](01-padrao-e-board.md): arrow em `const`; um componente por arquivo; funções, constantes e tipos em `utils/`; hooks em `hooks/`, um por arquivo; hook só no componente complexo, devolvendo dados e funções; `useCallback` e `useMemo` nos hooks; nos testes só mudam imports, caminhos de `vi.mock` e o lugar; os comentários que explicam o porquê vão junto.

## Esclarecimentos em relação à spec

- Componente cujo único estado é um hook de dados pronto, repassado sem mudar (`RestoreButton` com `useRestoreService`), não ganha um hook em volta.
- A arrow de `render` (do `Controller`) e de `editor` (do `InlineField`) que só desenha continua onde está (decisão do usuário, 2026-12-30); o que ela decide (`onLink`, `onUnlink`) vai para o hook. A conversão do valor de um campo (`fromLocalInput`) fica no JSX.
- `'reservar' | 'liberar' | 'bloquear'` vira `EnvAction`, em `actions/utils/types.ts`.

## Pendências

Três linhas de `pendencias.md` tocam nestes arquivos e **ficam lá**, porque todas mudam o comportamento: anunciar de novo o aviso de ação que não vale (`useBoardPage`), o status do ticket ao trocar a chave à mão (`editableFields`, precisa de decisão) e a cor dos chips de prazo no modal de reserva. Só os caminhos citados são atualizados.

## Casos de borda

Nada muda para quem usa: instalação própria, permissões e nomes de marca ficam como estão. O que o refactor pode quebrar, e quem cobre:

| Caso | Comportamento esperado | Teste |
|---|---|---|
| Sair de um campo alterado e clicar em "Usar" na mesma hora | salva antes, e a ação leva a versão nova | `servicesInline`, `actions/use`, `InlineField` |
| Clique duplo em "Usar", "Desbloquear", "Restaurar", "Foi engano" | um envio só | `use`, `block`, `restore`, `reservedDeploy` |
| Fechar o modal com campo aberto que falha ao salvar | o modal fica, com o erro | `InlineField`, `EnvModal` |
| Esc repetido ao fechar o modal | volta uma página só | `EnvModal` |
| Link direto de ação que não vale, ou sem permissão | avisa que mudou e não abre | `BoardPage`, `EnvModal`, `actions` |
| `/me` ainda carregando com `?acao=liberar` | espera antes de recusar | `actions` |
| Falha de rede ao salvar ou agir | aviso no lugar, com tentar de novo | `useFieldSave`, `InlineField`, `actions` |

## Pontos de atenção na revisão

1. **Funções congeladas.** `useCallback` com dependência faltando faz o campo salvar um valor antigo. Atenção ao `useInlineField` e ao `useEnvModal`.
2. **Ordem dos efeitos no campo editável.** Ao dividir o hook, o registro, o foco ao abrir e os ouvintes de clique têm de continuar na mesma ordem.
3. **Foco.** Os resgates (`useRescueFocus`) e a volta do foco ao valor depois de salvar: conferir só com teclado.
4. **Recarregamento rápido do Vite:** nenhum `.tsx` exporta outra coisa que não componente.

---

> Na execução, as tarefas 5 a 8 saíram num commit só: os arquivos do `environment` dependem uns dos outros.

### Tarefa 1: os portões enxergam `ui/` e `components/`

**Arquivos:** `scripts/lib/plan-gates.mjs`, `scripts/__tests__/plan-gates.test.mjs`

Arquivo alterado em `apps/web/src/features/<área>/` (qualquer subpasta) puxa todos os testes da área. Fora de `features/`, a regra de `hooks/` e `utils/` continua.

- [x] Testes falhando para `ui/`, `components/`, `components/inline/`, `hooks/` e `utils/`; trocar o caso "subpasta não puxa os testes da pasta de cima".
- [x] Ajustar `planGates`; `pnpm gates:test` verde.
- [x] Commit: `chore: portões rodam os testes da área inteira no web`

### Tarefa 2: o `board` em `ui/` e `components/`

- `BoardPage.tsx` para `ui/`; os outros `.tsx` para `components/`.
- Testes: `BoardPage.test` para `ui/__tests__/`; `ConsistencyLabel`, `EnvCard` e `TicketNotice` para `components/__tests__/`.
- Imports em `app/router.tsx`, `pages/dev/Vitrine.tsx` e `environment`.

- [x] Mover (`git mv`), ajustar imports, rodar os testes do board e o typecheck.
- [x] Commit: `chore: board com as pastas ui e components`

### Tarefa 3: pedidos de `actions`

- `useEnvironmentAction.ts` vira `hooks/`, um arquivo por hook: `useEnvironmentAction`, `useReserve`, `useRelease`, `useUse`, `useBlock`, `useUnblock`, `useDismissDeployNotice`, `useRestoreService`, `useRestoreDev`.
- `utils/constants.ts`: `STATE_CHANGED_NOTICE`, `REASON_OPTIONS`, `DURATION_OPTIONS`. `utils/types.ts`: `EnvAction`, `ActionCallbacks` e as props.

- [x] Mover, rodar os testes de `actions` e do board.
- [x] Commit: `chore: pedidos das ações em hooks próprios`

### Tarefa 4: modais e botões de `actions`

| Componente (em `components/`) | Hook |
|---|---|
| `ReserveModal`, `ReleaseModal`, `BlockModal` | `useReserveModal`, `useReleaseModal`, `useBlockModal` |
| `UseButton`, `UnblockButton` | `useUseButton`, `useUnblockButton` |
| `RestoreButton`, `RestoreDevButton` | sem hook novo (ver esclarecimentos) |
| `RestoreAction` | `useRestoreAction` |

Os sete testes vão para `components/__tests__/`.

- [x] Mover e implementar; testes de `actions` verdes.
- [x] Commit: `chore: modais e botões das ações no padrão novo`

### Tarefa 5: apoio de `environment`

- `utils/functions.ts`: o que hoje está em `editValues.ts` e `editableFields.ts`, `failureMessage`, `describeTicket`.
- `utils/constants.ts` e `utils/types.ts`: as constantes e os tipos dos componentes e de `inline/`.
- `utils/context.ts`: `InlineEditsContext`. `hooks/`: `useInlineEdits`, `useSettle`, `useFieldSave`, `useInlineEditsController`. `components/inline/InlineEditsProvider.tsx`.
- Testes: `editableFields.test` para `utils/__tests__/`; `useFieldSave.test` para `hooks/__tests__/`.

- [x] Mover, rodar os testes da área.
- [x] Commit: `chore: apoio e contexto do modal do ambiente no padrão novo`

### Tarefa 6: componentes do modal

| Componente (em `components/`) | Hook |
|---|---|
| `CopyLinkButton` | `useCopyLinkButton` |
| `DetailsPanel` | `useDetailsPanel` |
| `DetailsRow`, `PersonValue` (saem do `DetailsPanel`) | simples |
| `LinkedSection` | simples |
| `LinkedRow`, `LinkedTicket`, `LinkedTicketStatus`, `LinkedBranch` (saem do `rows()`) | simples |
| `ServicesTable` | `useServicesTable` |
| `ServiceRow` | `useServiceRow` |
| `NoServices` | simples |
| `ReservedDeployNote` | simples (só lê contexto) |
| `DismissDeployButton` | `useDismissDeployButton` |
| `EnvActions` | `useEnvActions` |
| `EnvSection`, `Note`, `OriginTag`, `StatusBadge` | simples |

`CopyLinkButton.test` vai para `components/__tests__/`. Imports em `history/HistoryRow.tsx` e `pages/dev/Vitrine.tsx`.

- [x] Mover e implementar; testes da área verdes.
- [x] Commit: `chore: componentes do modal do ambiente no padrão novo`

### Tarefa 7: a edição no lugar (`components/inline/`)

O `InlineField` (390 linhas) vira:

| Arquivo | O que faz |
|---|---|
| `InlineField.tsx` | chama o hook e desenha fechado ou aberto |
| `InlineFieldValue.tsx` | o botão com o valor |
| `InlineFieldFailure.tsx`, `InlineFieldTaken.tsx` | a falha e a disputa, com os botões |
| `FieldEditor.tsx` | chama o `editor` recebido |
| `hooks/useInlineField.ts` | junta os de baixo |
| `hooks/useFieldEdit.ts` | o rascunho, o envio e o que fecha |
| `hooks/useRegisterField.ts` | o registro para "salvar o que está aberto" |
| `hooks/useEditorFocus.ts` | o foco ao abrir e ao fechar |
| `hooks/useLeaveSave.ts` | salvar ao sair do campo |

Também: `TicketEditor` (`useTicketEditor`) e `UsageMenu` (`useUsageMenu`). Os testes `InlineField`, `UsageMenu`, `servicesInline` e `ticketInline` vão para `components/inline/__tests__/`.

- [x] Mover e implementar; testes da área verdes.
- [x] Commit: `chore: edição no lugar no padrão novo`

### Tarefa 8: o `EnvModal` em `ui/`

- `ui/EnvModal.tsx` com `hooks/useEnvModal.ts`, que junta `useActionGate` (a ação da URL vale agora?) e `useModalClosing` (presença, foco e fechar uma vez só).
- `EnvModal.test` vai para `ui/__tests__/`. Import em `board/ui/BoardPage.tsx`.

- [x] Mover e implementar; testes de `environment`, `board` e `actions` verdes.
- [x] Commit: `chore: modal do ambiente no padrão novo`

### Tarefa 9: lint e documentos

- [x] `eslint.config.mjs`: `environment` e `actions` em `WEB_PATTERN_FILES`; `pnpm lint` verde.
- [x] Spec e ADR 0019: a organização `ui/` e `components/` e os esclarecimentos acima.
- [x] `CLAUDE.md` (padrão no front-end e a regra dos portões) e `.claude/agents/revisor.md`.
- [x] `docs/design/docs/COMPONENTS.md`: os caminhos do modal e dos campos editáveis.
- [x] `pendencias.md` (caminhos), o índice da trilha e as histórias 03 a 09, onde a direção citar o padrão.
- [x] Commit: `docs: padrão com as pastas ui e components`

### Fechamento

- [x] `pnpm gates e2e/board.spec.ts e2e/reservations.spec.ts e2e/blocks.spec.ts e2e/environment-edit.spec.ts e2e/ticket-search.spec.ts e2e/ticket-from-deploy.spec.ts e2e/history.spec.ts e2e/vitrine.spec.ts`
- [x] No navegador, desktop e 375px, só com teclado: os pontos de atenção, reservar, usar, liberar, bloquear, desbloquear, editar cada campo (salvar, desfazer, disputa em duas abas), copiar o link, abrir por link direto e recarregar com o modal aberto.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog e merge.
