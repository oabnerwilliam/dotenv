# Arq 01 — Padrão de arquitetura do web e piloto no board

**Estado:** concluída ([PR #173](https://github.com/oabnerwilliam/dotenv/pull/173), plano aprovado em 2026-12-30) · **Branch:** `chore/arq-01-padrao-e-board` · **Depende de:** nada · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

> **Execução:** a sessão principal implementa, uma tarefa por vez (`CLAUDE.md`, "Fluxo de desenvolvimento"), com o `revisor` no fim.

**Objetivo:** registrar o padrão, fazer o lint e os portões acompanharem e refatorar `features/board` como referência, sem mudar comportamento.

**Abordagem:** primeiro os portões e a rede de testes; depois o board, das folhas para a página; por último o lint e os documentos. Os testes existentes são a prova: passam antes e depois, mudando só imports.

## Restrições globais

- `const` com arrow function em tudo; exports nomeados.
- Um componente por arquivo. Função que devolve JSX é componente.
- Funções, constantes e tipos em `utils/{functions,constants,types}.ts`; hooks em `hooks/`, um por arquivo.
- Hook só para componente **complexo** (estado, ref, efeito, consulta, mutação ou formulário). O hook devolve dados e funções, nunca JSX.
- Funções declaradas no hook e usadas fora de efeito: `useCallback`. Listas, objetos e cálculos derivados: `useMemo`. Booleano, texto e número: sem memo.
- Nos testes, só mudam imports, caminhos de `vi.mock` e o lugar do arquivo; nenhuma asserção.
- Os comentários que explicam o porquê vão junto com o trecho.

## Esclarecimentos em relação à spec

- Funções passadas dentro das opções de `useQuery` e `useMutation` (`queryFn`, `onError`) ficam ali: memoizá-las não muda nada.
- `useBoard` devolve o resultado sem `useMemo`: o React Query já entrega um objeto novo a cada desenho.
- A conferência `acao === 'reservar' || acao === 'liberar' || acao === 'bloquear'` sai: o `acaoParser` (`lib/urlState.ts`) já devolve só esses valores ou `null`.

## Pendências

Nenhuma de `pendencias.md` toca nos arquivos desta história sem mudar comportamento.

## Pontos de atenção na revisão

1. **Link de uma ação que não vale, duas vezes seguidas.** Com `onChanged` estável, o efeito do `EnvModal` deixa de rodar a cada desenho. Deve avisar e limpar o `?acao` nas duas. Teste na Tarefa 2.
2. **Modal saindo** (Esc repetido, clicar outro card durante a saída): não navega duas vezes nem fica com dois modais. Conferir no navegador.
3. **Trocar de projeto com uma conferência em andamento:** o `key={slug}` da `StatusLine` continua, e o aviso não passa para o outro projeto. Conferir no navegador.
4. **Abrir com `?destaque` em 375px:** a coluna rola até aparecer (o jsdom não mede). Conferir no navegador.
5. **Atualização automática com o modal aberto e um campo em edição:** o digitado continua. Conferir no navegador.

---

### Tarefa 1: os portões enxergam `hooks/` e `utils/`

**Arquivos:** `scripts/lib/plan-gates.mjs`, `scripts/__tests__/plan-gates.test.mjs`

- [x] **Teste**, falhando:

```js
for (const sub of ['hooks', 'utils']) {
  test(`fonte do web em ${sub}/: puxa os testes da pasta de cima`, () => {
    assert.deepEqual(plan([`apps/web/src/features/board/${sub}/arquivo.ts`]).unit.web, BOARD_TESTS);
  });
}
```

- [x] `pnpm gates:test` → FAIL nos dois casos novos (`web` vazio).
- [x] Em `planGates`: para arquivo de `apps/web/src/` numa pasta terminada em `/hooks` ou `/utils`, somar aos testes da pasta os de `<pasta de cima>/__tests__/`. "Sem teste próprio" só quando as duas não têm.
- [x] `pnpm gates:test` → PASS.
- [x] Commit: `chore: portões rodam os testes da tela quando muda hooks ou utils`

### Tarefa 2: rede de segurança

**Arquivos:** `apps/web/src/features/board/__tests__/BoardPage.test.tsx`

- [x] Acrescentar dentro de `describe('BoardPage')`. É um teste de caracterização: deve **passar antes** de qualquer mudança no código.

```tsx
it('link de uma ação que não vale limpa o ?acao, também na segunda vez', async () => {
  boardBackend(BOARD_ENVIRONMENTS);
  const app = openAt('/p/atlas/ambientes/temp?acao=reservar');
  await screen.findByRole('dialog', { name: 'Ambiente Temp' });
  await waitFor(() => expect(app.router.state.location.search).toBe(''));

  await act(() => app.router.navigate('/p/atlas/ambientes/temp?acao=reservar'));

  await waitFor(() => expect(app.router.state.location.search).toBe(''));
  expect(screen.queryByRole('dialog', { name: 'Reservar Temp' })).toBeNull();
});
```

- [x] `pnpm --filter @env/web exec vitest run src/features/board/__tests__/BoardPage.test.tsx --maxWorkers=3` → PASS.
- [x] Commit: `test: fixa o aviso de ação que não vale antes de refatorar o board`

### Tarefa 3: rótulos de branch e de ticket

**Arquivos** (em `features/board/`):
- Criar: `Sentence.tsx`, `DataText.tsx`, `NameList.tsx`, `DivergenceNote.tsx`, `TicketNoticeLine.tsx`, `TicketNoticeText.tsx`, `utils/functions.ts`, `utils/constants.ts`, `utils/types.ts`
- Modificar: `ConsistencyLabel.tsx`; imports em `../environment/EnvModal.tsx`, `__tests__/ConsistencyLabel.test.tsx`, `__tests__/TicketNotice.test.tsx`
- Apagar: `TicketNotice.tsx`

**Interfaces que as próximas tarefas usam:**
- `Sentence({ items: ReactNode[]; last?: string; separator?: string })`: padrões `' e '` e `', '`. Substitui as duas funções `sentence`.
- `DataText({ value: string })`: o `<span className="font-mono">`.
- `NameList({ list: string[]; max: number })`: a antiga `names`.
- `mainBranch(environment: EnvironmentView)`: a branch do serviço `mainServiceId`, ou `undefined`.
- `ticketNoticeLead(notice: TicketNotice): string`: o começo da linha do card.
- `TICKET_NOTICE_TITLE` em `utils/constants.ts`.

- [x] Criar os arquivos e mover o código. Os tipos das props vão para `utils/types.ts`.
- [x] `pnpm --filter @env/web exec vitest run src/features/board/__tests__/ConsistencyLabel.test.tsx src/features/board/__tests__/TicketNotice.test.tsx src/features/environment/__tests__/EnvModal.test.tsx --maxWorkers=3` → PASS.
- [x] `pnpm --filter @env/web run typecheck` → sem erros.
- [x] Commit: `chore: rótulos do board no padrão novo`

### Tarefa 4: colunas, card e estados

**Arquivos** (em `features/board/`):
- Criar: `BoardColumns.tsx`, `EnvCardField.tsx`, `StatusCommand.tsx`, `BoardLoadError.tsx`, `BoardStale.tsx`, `EnvironmentNotFound.tsx`, `BoardLoading.tsx`, `CardSkeleton.tsx`, `BoardEmpty.tsx`
- Modificar: `EnvColumn.tsx`, `EnvCard.tsx`, `StatusLine.tsx` (sai o `StatusCommand`), `utils/*`; import de `FROM_CARD` em `../environment/__tests__/EnvModal.test.tsx`
- Apagar: `BoardStates.tsx`

**Interfaces:**
- `utils/functions.ts`: `revealColumn(box: HTMLElement, status: EnvStatus): void`, `envPeople(environment: EnvironmentView): Person[]` com `Person = { role: 'Dev' | 'QA'; name: string }`, `ignoreRepeatedActivation(event: MouseEvent<HTMLAnchorElement>): void`.
- `utils/constants.ts`: `FROM_CARD`, `COLUMN_TITLES` (antes `TITLES`), `SKELETON_COUNTS` (antes `SKELETONS`).

`EnvCard` e `EnvColumn` só usam `useId` e rota: são simples, sem hook.

- [x] Criar os arquivos e mover o código.
- [x] `pnpm --filter @env/web exec vitest run src/features/board/__tests__/EnvCard.test.tsx src/features/board/__tests__/BoardPage.test.tsx --maxWorkers=3` → PASS.
- [x] `pnpm --filter @env/web run typecheck` → sem erros.
- [x] Commit: `chore: card, colunas e estados do board no padrão novo`

### Tarefa 5: hooks e linha de status

**Arquivos** (em `features/board/`):
- Mover: `useBoard.ts` e `useBoardRefresh.ts` para `hooks/`; `__tests__/useBoard.test.tsx` para `hooks/__tests__/`
- Criar: `hooks/useStatusLine.ts`
- Modificar: `StatusLine.tsx`, `utils/constants.ts` (`REFRESH_MS`)

**Interface:**

```ts
useStatusLine(props: Pick<StatusLineProps, 'query' | 'highlighted' | 'onHighlight'>): {
  busy: boolean;
  done: boolean;
  running: boolean;
  released: string[];
  failed: BoardRefresh['failed'];
  error: Error | undefined;
  refresh: () => void;
  toggle: (status: EnvStatus) => void;
}
```

`useCallback` depende dos campos (`query.isFetching`, `query.refetch`, `mutateAsync`), não dos objetos, que mudam a cada desenho.

- [x] Mover e implementar.
- [x] `pnpm --filter @env/web exec vitest run src/features/board/hooks/__tests__/useBoard.test.tsx src/features/board/__tests__/BoardPage.test.tsx --maxWorkers=3` → PASS.
- [x] Commit: `chore: hooks do board em pasta própria`

### Tarefa 6: `useBoardPage`

**Arquivos:** criar `features/board/hooks/useBoardPage.ts`; modificar `BoardPage.tsx` e `utils/*`.

**Para `utils/functions.ts`:** `withoutAcao(search: string): string`, `withAcao(search: string, acao: string): string`, `inStatus(environments, status)`, `findCardLink(box: HTMLElement | null, id: string | null): HTMLElement | undefined`.

**O hook devolve:**

| Grupo | Campos |
|---|---|
| Projeto | `name`, `slug` |
| Refs e foco | `heading`, `content`, `columnsBox`, `rescue` |
| Dados | `data`, `query` (o `useBoard`), `retry` (`RetryProps`), `hasColumns`, `atLimit`, `limitId` |
| Colunas | `columns: { status; environments; highlight: 'on' \| 'off' \| undefined }[]`, `counts`, `highlighted`, `highlight(status \| null)`, `reserveSearch` |
| Avisos | `showNotFound`, `dismissNotFound()`, `createdName`, `changedNotice` |
| Modal | `opened`, `swapped`, `action`, `closeModal()`, `changeAction(next)`, `handleChanged()`, `reloadOpened()`, `focusOnClose()`, `clearShown()` |
| Criação | `creating`, `openCreate()`, `closeCreate()`, `handleSaved(saved)` |

- O JSX do `BoardPage` não declara função nenhuma com lógica: todas as props de evento vêm do hook.
- Os ajustes de estado durante o desenho (`shown`, `notFound`) ficam no corpo do hook, como estão.
- O componente desestrutura o retorno (o lint de refs reclama de `page.heading` no JSX).

- [x] Implementar.
- [x] `pnpm --filter @env/web exec vitest run src/features/board/__tests__/BoardPage.test.tsx src/features/actions/__tests__/actions.test.tsx src/features/actions/__tests__/block.test.tsx src/features/environment/__tests__/EnvModal.test.tsx --maxWorkers=3` → PASS.
- [x] Commit: `chore: lógica do board no useBoardPage`

### Tarefa 7: lint e documentos

**Arquivos:** `eslint.config.mjs`, `docs/adr/0019-padrao-de-arquitetura-do-web.md`, `CLAUDE.md`, `.claude/agents/revisor.md`

- [x] Em `eslint.config.mjs`, um bloco para `apps/web/src/features/board/**/*.{ts,tsx}`, ignorando `**/__tests__/**`, com `'func-style': ['error', 'expression']`. A lista de pastas fica numa constante, que as próximas histórias aumentam. Não usar `no-restricted-syntax` no bloco: substituiria a proibição de `dangerouslySetInnerHTML`.
- [x] `pnpm lint` → PASS. Conferir que a regra pega: trocar uma arrow do board por `function`, rodar (FAIL) e desfazer.
- [x] ADR 0019: contexto, o padrão, o que foi descartado (React Compiler por enquanto; um PR só; duas passadas) e consequências, apontando para a spec.
- [x] `CLAUDE.md`: o padrão em "Como implementar > Front-end"; a trilha `arq` (`chore/arq-NN-slug`, `chore(arq): …`) no passo 3 do fluxo e em "Git e GitHub".
- [x] `revisor.md`: em "Regras do projeto que o diff quebre", citar o ADR 0019 para código do web (o lint não vê um componente com função ou constante no mesmo arquivo).
- [x] Commit: `docs: registra o padrão de arquitetura do web e cobra no lint`

### Fechamento

- [x] `pnpm gates e2e/board.spec.ts e2e/reservations.spec.ts e2e/blocks.spec.ts e2e/environment-edit.spec.ts` → verde.
- [x] No navegador, em desktop e 375px, só com teclado: os pontos de atenção 2 a 5, criar ambiente, reservar pelo card, abrir por link direto e recarregar com o modal aberto.
- [x] `revisor`, push, PR, pareceres, atualizar o backlog e merge.
- [ ] **Parar:** o usuário revisa o board e ajusta o padrão antes da [02](02-environment-actions.md). O que mudar entra na spec e no ADR.
