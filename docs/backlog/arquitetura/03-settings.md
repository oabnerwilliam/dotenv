# Arq 03 — `settings` no padrão

**Estado:** concluída ([PR #175](https://github.com/oabnerwilliam/dotenv/pull/175), plano aprovado em 2026-12-30) · **Branch:** `chore/arq-03-settings` · **Depende de:** arq 02 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**A história:** como quem mantém o web, quero `features/settings` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

**Abordagem:** primeiro o apoio e os hooks de dados (todo o resto depende deles); depois as peças comuns; então uma tela por vez (Ambientes, Serviços, Regras); por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports e o lugar do arquivo.

## Restrições globais

As da [arq 01](01-padrao-e-board.md) e os ajustes da [arq 02](02-environment-actions.md): arrow em `const`; um componente por arquivo; `ui/` (tela principal) e `components/`; funções, constantes e tipos em `utils/`; hooks em `hooks/`, um por arquivo; hook só no componente complexo, devolvendo dados e funções; `useCallback` e `useMemo` nos hooks; nos testes só mudam imports e o lugar; os comentários que explicam o porquê vão junto.

## Decisões do plano

- A área tem **três telas principais** (as que a rota abre): `EnvironmentsPanel`, `ServicesPanel` e `RulesPanel` vão para `ui/`. `SettingsPanel` (moldura) e `SettingsRedirect` vão para `components/`.
- `FormModal`, `useModalSubmit`, `SettingsPanel`, `PanelStates` e alguns hooks são usados por outras áreas (`actions`, `board`, `connections`, `environment`, `history`, `pipeline-notice`, `projects`). Ficam em `settings`; nessas áreas muda só o caminho do import. Levar peças para `src/components` não é desta história.
- `useRulesSection` (o formulário de uma seção das Regras) continua um hook só; a lógica pura dele (`validate`, `same`, `only`) vai para `utils/functions.ts`.
- `AutomationSection` e `TrackerKeySection` só repassam o `useRulesSection`: não ganham hook em volta.
- Funções repetidas em mais de um hook (`byName`, `isStale`) viram uma só em `utils/functions.ts`.
- O bloco dos status que liberam (`StatusChoice`) vira um componente por situação: `StatusChoiceReadOnly`, `StatusChoiceLoading`, `StatusChoiceUnavailable` e `StatusChoiceList`; o hook diz qual mostrar. *(Decisão do usuário, 2026-12-30.)* O texto de "Carregando" e o aviso de status sumido ficam em `StatusChoiceNotice`, para o leitor de tela continuar anunciando o aviso.
- As linhas das listas, hoje `Row` nos dois painéis, viram `EnvironmentRecordRow` e `ServiceRecordRow`.

## Arquivos

```
features/settings/
  ui/            EnvironmentsPanel, ServicesPanel, RulesPanel  (+ __tests__/ com os sete testes)
  components/    os outros componentes
  hooks/         um hook por arquivo
  utils/         functions.ts, constants.ts, types.ts
```

## Pendências e outras histórias

- Nenhuma linha de `pendencias.md` toca em `features/settings`.
- A onboarding [01](../onboarding/01-textos-e-dicas.md) (e, antes dela, a chore [21](../chore/21-credencial-em-dois-campos.md)) vem depois na fila: os caminhos citados nos planos delas são atualizados aqui.

## Casos de borda

Nada muda para quem usa: instalação própria e nomes de marca ficam como estão. O que o refactor pode quebrar, e quem cobre:

| Caso | Comportamento esperado | Teste |
|---|---|---|
| Membro (não admin) abre as Regras | vê tudo desativado, sem botões | `RulesPanel` |
| Falha ao carregar ou atualizar um painel | faixa com "Tentar de novo"; o foco não se perde | `EnvironmentsPanel`, `ServicesPanel`, `RulesPanel` |
| Dois envios ou dois cliques no mesmo instante | um pedido só | `EnvironmentsPanel`, `ServicesPanel`, `RulesPanel` |
| Outra pessoa gravou antes | aviso, o digitado fica, "Recarregar" traz o atual | os três painéis |
| Salvar uma seção das Regras com outra alterada | a outra continua alterada e salva depois | `RulesPanel`, `RulesAutomations`, `RulesRelease` |
| Sair com algo não salvo | pergunta antes; salvar durante o aviso segue sozinho | `RulesPanel` |
| Importar sem vaga, ou com a plataforma fora do ar | bloqueia e explica | `Import` |
| Gravar um cadastro e voltar ao board | o board mostra o novo | `boardRefresh` |
| Reservar, bloquear e criar conexão (usam o `FormModal`) | iguais | testes de `actions` e `connections` |

## Pontos de atenção na revisão

1. **`useRulesSection`.** Dependência faltando num `useCallback` salva valor antigo ou versão velha. Os dois efeitos continuam na mesma ordem.
2. **`useConflict`.** `clear` é dependência de efeito: tem de continuar estável.
3. **Um envio por vez.** As travas por `useRef` (`takeTurn`, `useModalSubmit`, ordem dos serviços) continuam sendo referência, não estado.
4. **Classes do Tailwind** que passam para `constants.ts`: conferir as colunas no navegador.
5. **Recarregamento rápido do Vite:** nenhum `.tsx` exporta outra coisa que não componente.

---

> Na execução, as tarefas 1 a 6 saíram num commit só: os arquivos da área dependem uns dos outros.

### Tarefa 1: apoio puro

- `utils/constants.ts`: `SETTINGS_PAGES`, `ENVIRONMENT_LIMIT_MESSAGE`, `SERVICE_LIMIT_MESSAGE`, as colunas, `ROW_CLASS`, `LIST_CLASS`, `HINT_CLASS`, `DATA_FIELD`, as opções dos selects e das automações, os campos de cada seção das Regras, `NO_KEY`, `NO_TRACKER`.
- `utils/functions.ts`: `settingsPath`, `settingsLabel`, `byName`, `isStale`, os `toValues` de ambiente e serviço, `validate`, `same`, `only`.
- `utils/types.ts`: as props e os tipos hoje nos componentes e hooks.

- [x] Rodar os testes da área antes de mexer (ponto de partida verde).
- [x] Mover, ajustar os importadores, `typecheck`. Commit: `chore: apoio das configurações em utils`

### Tarefa 2: hooks de dados

`hooks/`, um por arquivo: `useSettingsCache`, `useSettingsQuery`, `useServices`, `useSaveService`, `useOrderServices`, `useRemoveService`, `useEnvironments`, `useSaveEnvironment`, `useArchiveEnvironment`, `useEnvironmentSuggestions`, `useImportServices`, `useImportEnvironments`, `useRepositories`, `useRules`, `useSaveRules`, `useRulesStatuses`, `useRulesSection`, `useConflict`, `useLeaveGuard`, `useModalSubmit` (sai do `FormModal.tsx`). Com `useCallback` e `useMemo` onde o padrão pede.

- [x] Mover e memoizar; testes da área verdes. Commit: `chore: hooks das configurações no padrão novo`

### Tarefa 3: peças comuns (`components/`)

| Componente | Hook |
|---|---|
| `FormModal` | `useFormModal` |
| `ConflictBanner` | `useConflictBanner` |
| `PanelStates` (era `SettingsStates.tsx`) | `usePanelStates` |
| `RowsSkeleton`, `RulesSkeleton` | simples |
| `Values`, `OptionalData`, `EmptyList`, `AddButton` (eram `RecordList.tsx`) | simples |
| `CheckRow`, `SelectionSummary` (eram `ImportParts.tsx`) | simples |
| `SettingsPanel`, `SettingsLink`, `SettingsRedirect` | simples |

- [x] Mover e implementar; testes verdes. Commit: `chore: peças comuns das configurações no padrão novo`

### Tarefa 4: Ambientes

| Componente | Hook |
|---|---|
| `ui/EnvironmentsPanel` | `useEnvironmentsPanel` |
| `EnvironmentRecordRow` | simples |
| `EnvironmentModal` | `useEnvironmentModal` |
| `ArchiveEnvironmentModal` | `useArchiveEnvironmentModal` |
| `ImportEnvironmentsModal` | `useImportEnvironmentsModal` |

- [x] Mover e implementar; testes verdes. Commit: `chore: tela de ambientes no padrão novo`

### Tarefa 5: Serviços

| Componente | Hook |
|---|---|
| `ui/ServicesPanel` | `useServicesPanel` |
| `ServiceRecordRow` | simples |
| `ServiceModal` | `useServiceModal` |
| `RemoveServiceModal` | `useRemoveServiceModal` |
| `ImportServicesModal` | `useImportServicesModal` |

- [x] Mover e implementar; testes verdes. Commit: `chore: tela de serviços no padrão novo`

### Tarefa 6: Regras

| Componente | Hook |
|---|---|
| `ui/RulesPanel` | `useRulesPanel` |
| `RulesSections` (sai do `RulesPanel`) | `useRulesSections` |
| `RulesSection`, `TrackerKeySection`, `AutomationSection` | simples |
| `AutomationSwitch` (sai do `AutomationSection`) | simples |
| `ReleaseSection` | `useReleaseSection` |
| `StatusChoice` (sai do `ReleaseSection`) | `useStatusChoice` |
| `StatusChoiceReadOnly`, `StatusChoiceLoading`, `StatusChoiceUnavailable`, `StatusChoiceList`, `StatusChoiceNotice` | simples |
| `BranchRulesSection` | `useBranchRulesSection` |

Os sete testes vão para `ui/__tests__/`.

- [x] Mover e implementar; testes verdes. Commit: `chore: tela de regras no padrão novo`

### Tarefa 7: lint e documentos

- [x] `eslint.config.mjs`: `settings` em `WEB_PATTERN_FILES`; `pnpm lint` verde.
- [x] `docs/design/docs/COMPONENTS.md`, os planos da chore 21 e da onboarding 01 (caminhos) e o índice da trilha.
- [x] Commit: `docs: configurações no padrão de arquitetura`

### Fechamento

- [x] `pnpm gates e2e/settings.spec.ts e2e/import.spec.ts e2e/reservations.spec.ts e2e/blocks.spec.ts e2e/connections.spec.ts e2e/pipeline-notice.spec.ts e2e/ticket-reading.spec.ts`
- [x] No navegador, desktop e 375px, só com teclado: cadastrar, editar, ordenar, remover, arquivar e importar; salvar e descartar cada seção das Regras; sair com algo não salvo; disputa em duas abas; link direto e recarregar em cada subpágina.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog e merge.
