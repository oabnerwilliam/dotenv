# Chore 26 — "Adicionar …" nos campos vazios do modal do ambiente

**Estado:** concluída ([PR #167](https://github.com/oabnerwilliam/dotenv/pull/167), plano aprovado em 2026-12-29) · **Branch:** `chore/f2-adicionar-nos-campos-vazios` · **Depende de:** fase 2: 30 · **Spec:** nenhuma própria (muda o "Valor fechado" de `SCREENS.md`, "Editar no modal do ambiente") · **Tela:** alterada (modal do ambiente) · **Origem:** pedido do usuário em 2026-12-29

## O problema

No modal do ambiente, um campo editável sem valor mostra "—". O valor já é um botão que abre o editor, mas o traço não dá a entender que dá para clicar e preencher.

## Como está hoje

- `apps/web/src/features/environment/inline/InlineField.tsx`: fechado, é um `button` com o texto `sr-only` "Editar :campo: " e o `display` que quem usa passa.
- `DetailsPanel.tsx` (Dev, QA), `LinkedSection.tsx` (ticket, status) e `ServicesTable.tsx` (branch, data) passam `<NotInformed />` como `display` quando não há valor.

## Decisões (usuário, 2026-12-29)

1. **Aparência: texto cinza, como nos gerenciadores de tarefas** (opção escolhida). Só o texto apagado; a borda e o fundo aparecem ao passar o mouse; no toque e abaixo de 768px, o sublinhado tracejado de hoje.
2. **A data de deploy também ganha "Adicionar data"** quando o serviço tem branch e não tem data.

## Abordagens

- **A. O `InlineField` desenha o vazio (escolhida).** Quem usa passa o texto do vazio; a aparência fica num lugar só e o TypeScript obriga todo campo novo a informar o texto.
- **B. Cada tela troca o `NotInformed` por um texto próprio (descartada).** A mesma classe repetida em três arquivos, e o nome do botão continuaria "Editar Dev: Adicionar Dev".
- **C. Um botão com borda sempre visível (descartada pelo usuário).**

## Textos

| Campo | Texto na tela | Nome do botão (leitor de tela) |
|---|---|---|
| Ticket | Adicionar ticket | Adicionar ticket |
| Status do ticket | Adicionar status | Adicionar status do ticket |
| Dev | Adicionar Dev | Adicionar Dev |
| QA | Adicionar QA | Adicionar QA |
| Branch do serviço | Adicionar branch | Adicionar branch de :serviço |
| Data de deploy | Adicionar data | Adicionar data de deploy de :serviço |

O nome começa pelo texto visível (WCAG 2.5.3). Com valor, o nome continua "Editar :campo: :valor".

## O que não muda

O "—" passa a querer dizer "não se edita aqui": "Branch" de "Ligado a" (copiada do serviço de referência), status do ticket ligado ao gerenciador, previsão do bloqueio, último deploy e a data de um serviço sem branch. Cards do board e tabelas das Configurações também ficam como estão. Salvar, Esc, falha, disputa, API e `packages/shared` não mudam.

## Casos de borda

| Caso | Comportamento | Teste |
|---|---|---|
| Apagar o valor e salvar | O botão volta a "Adicionar …", com o foco nele | `InlineField.test`, `servicesInline.test` |
| Ticket só com título ou só com chave | Não é vazio: mostra o que tem | `ticketInline.test` |
| Ticket ligado sem status | "—", sem botão | `ticketInline.test` |
| Serviço sem branch | A data mostra "—", sem "Adicionar data" | `EnvModal.test` |
| 375px, coluna "Deploy" estreita | "Adicionar data" quebra entre as palavras, nunca no meio de "Adicionar" | conferência no navegador |
| Usuário sem permissão | Não se aplica: todo membro da equipe edita o ambiente | — |
| Falha ao carregar, instalação própria, marcas | Nada novo: sem consulta, variável ou nome de plataforma | teste de neutralidade dos portões |

Pendências: a de "trocar a chave do ticket à mão mantém o status" mexe em `editableFields.ts`, que esta história não toca; fica em `pendencias.md`.

## Plano de implementação

> Implementado na sessão principal, uma tarefa por vez, com TDD (`CLAUDE.md`, "Fluxo de desenvolvimento").

**Interface** (`InlineField`):

```ts
/** O valor na tela, quando fechado; sem valor, `null`. */
display: ReactNode;
/** O que o botão diz sem valor: "Adicionar Dev". Obrigatória ao fim da tarefa 3. */
emptyLabel: string;
/** Completa o nome do botão vazio, só para o leitor de tela: "de batch". */
emptyContext?: string;
```

Com `display` vazio, o botão mostra `emptyLabel` em `text-fg-muted` (mantendo `HINT_CLASS`), seguido de `emptyContext` em `sr-only`, sem o "Editar :campo: ".

Os testes que hoje acham um campo vazio por `^Editar :campo:` passam a aceitar também `Adicionar …` (`InlineField.test`, `UsageMenu.test`, `ticketInline.test`, `servicesInline.test`, `BoardPage.test`, e o `EMPTY` do `EnvModal.test`).

### Tarefa 1 — Base, com Dev e QA

**Arquivos:** `inline/InlineField.tsx`, `DetailsPanel.tsx`; teste `inline/__tests__/InlineField.test.tsx`.

- [x] Teste falhando: sem Dev, existe o botão de nome exato "Adicionar Dev", sem "—" nem "Não informado" na linha; clicar abre o combobox "Dev" com o foco.
- [x] Teste falhando: apagar o Dev e dar Enter deixa o botão "Adicionar Dev" com o foco.
- [x] `emptyLabel` (ainda opcional) e `emptyContext` no `InlineField`; `display={who ? person(who.name) : null}` no `DetailsPanel`.
- [x] `vitest run` só do `InlineField.test` e do `UsageMenu.test`; commit.

### Tarefa 2 — Ticket e status

**Arquivos:** `LinkedSection.tsx`; teste `inline/__tests__/ticketInline.test.tsx`.

- [x] Testes falhando: ambiente sem ticket tem "Adicionar ticket" e "Adicionar status do ticket" (texto visível "Adicionar status"); ticket só com título mantém "Editar ticket: …"; ticket ligado sem status não tem botão de status e mostra "Não informado".
- [x] `emptyLabel` nos dois campos; `display` `null` sem valor. O `NotInformed` do status ligado fica.
- [x] Rodar só o `ticketInline.test`; commit.

### Tarefa 3 — Branch e data dos serviços

**Arquivos:** `ServicesTable.tsx`, `inline/InlineField.tsx`; testes `inline/__tests__/servicesInline.test.tsx` e `__tests__/EnvModal.test.tsx`.

- [x] Testes falhando: serviço sem branch tem "Adicionar branch de batch" e a data mostra "Não informado", sem botão; com branch e sem data, "Adicionar data de deploy de batch"; apagar a branch devolve "Adicionar branch de batch". No `EnvModal.test`, os campos editáveis vazios mostram "Adicionar …" e os não editáveis seguem "—Não informado".
- [x] `emptyLabel` e `emptyContext` nos dois campos; `emptyLabel` passa a obrigatória.
- [x] Rodar os dois arquivos; `pnpm --filter web typecheck`; commit.

### Tarefa 4 — Desenho, conferência e entrega

- [x] `docs/design/docs/SCREENS.md`: tabelas de "Ligado a" e "Detalhes", "Serviços" e "Valor fechado" com o texto "Adicionar …"; `COMPONENTS.md`, "Campos editáveis do ambiente": o estado vazio.
- [x] `docs/design/screens/App-Ambiente*.html`: trocar o "—" dos campos editáveis vazios pelo texto cinza.
- [x] `pnpm gates e2e/board.spec.ts`.
- [x] Navegador, desktop e 375px, só com teclado: screenshots em `test-results/homologacao/`. Se "Adicionar" quebrar no meio na coluna "Deploy", alargar a coluna de 76px para 88px abaixo de 768px.
- [x] Revisor; índices do backlog (`README.md` e `chore/README.md`) e estado desta história; PR `chore(fase 2): "Adicionar …" nos campos vazios do modal do ambiente`.

## O que mudou na implementação

- A coluna "Deploy" foi para 88px abaixo de 768px, e isso não bastou: com a validação de consistência desligada a célula é a última, ganha mais margem e "Adicionar" ainda quebrava (achado do revisor, confirmado por medição). O texto do convite ganhou `wrap-normal`; valores digitados continuam quebrando em qualquer ponto.
- O teste de axe de `e2e/environment-edit.spec.ts` ganhou um passo com os campos vazios, a validação desligada e 375px.
- Nos HTMLs de design, a data de um serviço sem branch deixou de ser desenhada como botão, como é no app.

## Critérios de aceite

- [x] Todo campo editável vazio do modal mostra "Adicionar …" em cinza, e clicar ou dar Enter abre o editor.
- [x] O que não se edita continua com "—".
- [x] Campo preenchido, salvar, Esc, falha e disputa funcionam como antes.
- [x] Portões e CI verdes, parecer do revisor.
