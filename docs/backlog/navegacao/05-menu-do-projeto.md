# Navegação 05 — Menu lateral como menu do projeto

**Estado:** concluída · **Branch:** `feat/nav-05-menu-do-projeto` · **Depende de:** nav 01 · **Antes de:** nav 02 e 03 (as duas partem do menu novo) · **Spec:** [menu do projeto](../../superpowers/specs/2026-12-10-menu-do-projeto-design.md) · **Tela:** alterada (menu lateral e select da nav) · **Origem:** pedido do usuário em 2026-12-10

Como membro, quero que o menu lateral seja o menu do projeto em que estou trabalhando, e trocar ou criar projeto pelo select da nav, porque troco pouco de projeto e o menu fica mais limpo.

> Número 05, mas é feita **antes** da 02: assim não foi preciso renumerar as outras nem quebrar links.

## Decisões do usuário (2026-12-10)

- O menu lateral não lista projetos; trocar de projeto só pelo select da nav, que continua sempre à vista.
- "Novo projeto" vira a **última linha do select**, depois de um divisor.
- História própria, antes da 02. A tela de projetos fica como ideia futura.

## Como está hoje

- `SideNav` (aberto): bloco da equipe; `nav "Projetos"` com a lista (o atual vira título com as seções indentadas embaixo, os outros são links), esqueleto, erro, "Nenhum projeto." e o botão "Novo projeto" (abre `ProjectCreateModal`, montado no `SideNav`); "Recolher"; alça.
- `SideNav` (recolhido): sigla da equipe; `nav "Projetos"` com quadrados de sigla e "+"; `nav "Seções do projeto"` com os ícones.
- `ProjectSelect`: `Select` compacto (Radix) com os slugs; desativado sem projeto ("nenhum"), carregando ou com erro.
- `Select` (`components/ui`): só opções de valor; o Radix exige `value` não vazio em cada item.
- `ProjectCreateModal`: `Modal` com `focusOnClose(opener)`; criado o projeto, o foco vai ao título do board novo.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** menu lateral só com o projeto aberto; trocar e criar projeto pelo select da nav.

**Arquitetura:** o `Select` ganha uma prop opcional `action` (uma linha de ação depois de um divisor, que não vira valor). O `ProjectSelect` usa essa linha para abrir o `ProjectCreateModal`, que sai do `SideNav`. O `SideNav` perde a lista de projetos e passa a mostrar o título do projeto e as seções como itens principais.

**Tecnologias:** React 19, Radix Select (`radix-ui`), Tailwind v4, Vitest + Testing Library, Playwright.

### Restrições globais

- A linha de ação usa um valor interno `'__acao__'` (sublinhado nunca é válido num slug de projeto, então não colide). Escolhê-la **não** chama `onValueChange`, **não** muda o valor e **não** navega.
- Texto da linha: **"Novo projeto"**, com ícone `Plus` (`aria-hidden`). Divisor com `SelectPrimitive.Separator`.
- `nav` do menu aberto e do recolhido: `aria-label="Seções do projeto"`. Não existe mais `nav "Projetos"` no menu.
- Select: desativado só **carregando** ou **com erro**; com a lista vazia fica ativo, mostra "nenhum" e só a linha "Novo projeto" (sem o texto "Nenhuma opção.").
- Só tokens; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.

### Foco da revisão

1. **Foco ao fechar o modal aberto pelo select:** Esc ou "Cancelar" devolvem o foco ao select (combobox "Projeto"), não ao `body`. Teste na tarefa 2.
2. **Criar pelo select leva o foco ao título do board novo** e ele fica lá (o select não o rouba ao fechar). Teste na tarefa 2 e no e2e.
3. **Equipe sem projeto:** dá para criar o primeiro projeto pelo select, só com teclado. Teste na tarefa 2.
4. **Nome de projeto longo** no título do menu: corta com reticências, tem `title`, não empurra o "Recolher". Conferência a 375px e no desktop (tarefa 5).
5. **Abrir `/p/:projeto` com a lista ainda carregando:** o menu não pisca "vazio"; mostra o esqueleto até a lista chegar. Teste na tarefa 3.

---

### Tarefa 1: Design e documentação

**Arquivos:**
- Modificar: `docs/design/screens/App-Casca-Menu-Aberto.html`, `App-Casca-Recolhida.html`, `App-Casca-Nomes-Longos.html` (sem lista de projetos; título do projeto + seções como itens principais), `App-Casca-Seletor-Aberto.html` e `App-Casca-Seletor-Longo.html` (divisor e "Novo projeto" no fim da lista); conferir `App-Casca-Menu-Largo.html` e `App-Casca-Nav-Escondida.html`.
- Modificar: `docs/design/docs/SCREENS.md` (menu lateral e seletor de projeto), `docs/design/docs/COMPONENTS.md` (`Select` com `action`).

- [x] **Passo 1:** ler `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`, `tokens.css` e as telas acima.
- [x] **Passo 2:** adaptar as telas, desktop e 375px, só com tokens existentes: título do projeto (peso semibold, cor `fg`, reticências), seções sem recuo nem linha tracejada; no select, divisor `line` e a linha "Novo projeto" em `fg-muted` com o `+`, com estados de destaque e foco.
- [x] **Passo 3:** atualizar `SCREENS.md` e `COMPONENTS.md` com as regras das restrições globais.
- [x] **Passo 4:** `pnpm lint` sem erro (inclui a varredura dos HTMLs).
- [x] **Passo 5:** commit `docs(design): menu lateral do projeto e "Novo projeto" no seletor`.

### Tarefa 2: Linha de ação no `Select` e "Novo projeto" no `ProjectSelect`

**Arquivos:**
- Modificar: `apps/web/src/components/ui/Select.tsx`, `apps/web/src/app/layout/ProjectSelect.tsx`
- Teste: `apps/web/src/app/layout/__tests__/ProjectSelect.test.tsx`; se existir teste do `Select` em `components/ui/__tests__/`, o caso da ação entra lá.

**Interfaces:**
- Produz, em `Select`:
  ```ts
  action?: { label: string; icon?: ReactNode; onSelect: () => void };
  ```
  Renderiza, depois das opções, `Separator` e um `Item value="__acao__"` com o ícone e o rótulo. Com `action` e sem opções, não mostra `emptyText`. O `onValueChange` passado ao Radix desvia `'__acao__'`: guarda o pedido e chama `action.onSelect()` em `Content.onCloseAutoFocus`, **depois** de o Radix devolver o foco ao gatilho. Assim o `Modal` registra o gatilho como `opener`.
- `ProjectSelect` monta o `ProjectCreateModal` (estado `creating`), com `action={{ label: 'Novo projeto', icon: <Plus …/>, onSelect: () => setCreating(true) }}` e `disabled={!projects}`.

- [x] **Passo 1: testes que falham** (em `ProjectSelect.test.tsx`):
  - `a lista termina com "Novo projeto", depois dos projetos`: abrir o select em `/p/atlas`; `getAllByRole('option')` com nomes `['atlas', 'hydra', 'Novo projeto']`; existe `separator` na lista.
  - `"Novo projeto" abre o modal sem mudar o projeto`: escolher pelo teclado (`ArrowDown` até ela e `Enter`) → `dialog "Novo projeto"` com o foco em "Nome do projeto"; `app.path()` continua `/p/atlas`; o select continua com `~/projetos/atlas`.
  - `Esc no modal devolve o foco ao select`: depois de abrir, `Escape` → `combobox "Projeto"` com foco (dentro de `waitFor`).
  - `criar pelo select leva ao board novo com o foco no título`: preencher o nome, enviar → caminho `/p/<slug>` e `h1 "Board"` focado, e continua focado depois de um `waitFor` curto.
  - Trocar o teste `sem projeto fica desativado, com "nenhum"` por `sem projeto fica ativo só para criar`: lista vazia → select ativo, texto `nenhum`, a única opção é "Novo projeto", e não aparece "Nenhuma opção.".
  - `carregando ou com erro, o select fica desativado` (`projectsHeld` e `projectsAnswers(..., 500)`).
- [x] **Passo 2:** rodar `pnpm --filter @env/web exec vitest run src/app/layout/__tests__/ProjectSelect.test.tsx` e ver falhar.
- [x] **Passo 3:** implementar `action` no `Select` e o uso no `ProjectSelect`. Antes, conferir na documentação do Radix Select instalado o `Separator` e o `onCloseAutoFocus` do `Content`.
- [x] **Passo 4:** rodar o teste e ver passar; rodar também os testes que usam `Select` (`vitest run --changed`).
- [x] **Passo 5:** commit `feat(web): "Novo projeto" no seletor de projeto da nav`.

### Tarefa 3: Menu lateral do projeto

**Arquivos:**
- Modificar: `apps/web/src/app/layout/SideNav.tsx` (remove a lista, o "Novo projeto" e o `ProjectCreateModal`; a prop `projects` só serve para saber se ainda carrega).
- Teste: `apps/web/src/app/layout/__tests__/SideNav.test.tsx`; ajustar `AppShell.test.tsx`, `features/projects/__tests__/ProjectCreateModal.test.tsx`, `ProjectRenameModal.test.tsx`, `ProjectArchiveModal.test.tsx` e `pages/__tests__/HomePage.test.tsx`, que procuram `nav "Projetos"` ou o botão "Novo projeto" do menu. O modal passa a abrir pelo select (opção "Novo projeto"), e o nome do projeto fica no título do menu (`getByTitle`).

**Interfaces:**
- Consome: `ProjectSelect` com a ação (tarefa 2), para os testes que criavam projeto pelo menu.
- `SideNavProps` continua `{ team, projects, failed, current }`.

- [x] **Passo 1: testes que falham** (reescrever os de lista em `SideNav.test.tsx`):
  - `mostra só o projeto aberto, com as seções como itens principais`: em `/p/atlas/historico` com `[ATLAS, HYDRA, VEGA]` → não existe `navigation "Projetos"`; `navigation "Seções do projeto"` tem os links `['Board', 'Histórico', 'Configurações']` nessa ordem; `getByTitle('Atlas')` com o texto "Atlas" e sem link; nenhum link "Hydra" ou "Vega" no menu; `aria-current` como hoje.
  - `recolhido não tem projetos nem "Novo projeto"`: só a sigla da equipe e os três ícones (com `title`); `queryByRole('link', { name: 'Hydra' })` e `queryByRole('button', { name: 'Novo projeto' })` nulos dentro do menu.
  - `fora de um projeto, o menu só tem a equipe`: em `/equipe/membros` → sem `navigation "Seções do projeto"`, com a equipe e o "Recolher".
  - `carregando a lista, o menu mostra o esqueleto do projeto`: com `projectsHeld`, `aria-busy="true"` na `nav "Seções do projeto"` e o texto `sr-only` "Carregando projeto"; depois de `release()`, aparecem o título e os links.
  - `com falha na lista, o menu não mostra seções` (a página já explica a falha).
  - Manter o drawer com Board marcado, a equipe, o botão da nav, o foco ao alternar, a tela estreita (navegar agora pelo select), a região que rola (agora com `nav "Seções do projeto"` dentro da região) e a largura.
  - Apagar: `outro projeto leva ao board dele`, `escolher outro projeto no menu leva o foco ao título`, `abrir o projeto em outra aba…`, e os de "Novo projeto" desativado e "Nenhum projeto." (esses casos passam para o `ProjectSelect`).
- [x] **Passo 2:** rodar `vitest run src/app/layout/__tests__/SideNav.test.tsx` e ver falhar.
- [x] **Passo 3:** implementar. Aberto: o título do projeto (`div` com `title`, reticências, como o `CurrentProject` de hoje sem o `›`) acima de uma `nav "Seções do projeto"` com `ITEM_CLASS`, sem recuo nem borda tracejada; esqueleto (1 título + 3 linhas) enquanto `!projects && !failed`. Recolhido: tira a `nav "Projetos"` e a primeira `Rule` dela; mantém a `Rule` entre a equipe e as seções.
- [x] **Passo 4:** ajustar os testes dos outros arquivos listados; rodar `pnpm --filter @env/web exec vitest run` (o pacote web inteiro) e ver tudo passar.
- [x] **Passo 5:** commit `feat(web): menu lateral passa a ser o menu do projeto aberto`.

### Tarefa 4: Ponta a ponta

**Arquivos:** `e2e/projects.spec.ts`, `e2e/board.spec.ts`, `e2e/members.spec.ts`, `e2e/shell.spec.ts`.

- [x] **Passo 1:** trocar `createProject` e os `button('Novo projeto')` por: abrir o `combobox "Projeto"` e escolher a opção "Novo projeto". O caso "Esc devolve o foco" passa a esperar o foco no combobox. Trocar `projectsNav(...).getByTitle(...)` pelo título no menu lateral, e os cliques em projeto pelo select.
- [x] **Passo 2:** no teste `criar … de qualquer tela e largura`, manter os quatro pontos de partida (menu recolhido, `/equipe/membros`, projeto inexistente, 375px). No de 375px, o select fica na segunda fileira da nav.
- [x] **Passo 3:** novo caso em `projects.spec.ts`: `equipe sem projeto cria o primeiro pelo select, só com teclado`. Arquivar o único projeto, Tab até o select, abrir, ir até "Novo projeto", Enter, preencher e enviar.
- [x] **Passo 4:** `pnpm gates e2e/projects.spec.ts e2e/board.spec.ts e2e/members.spec.ts e2e/shell.spec.ts` verde.
- [x] **Passo 5:** commit `test(e2e): trocar e criar projeto pelo seletor da nav`.

### Tarefa 5: Conferência, revisão e entrega

- [x] **Passo 1:** usar o app no navegador (Playwright), em desktop e 375px, só com teclado: trocar de projeto, criar, cancelar o modal, nome longo de projeto, equipe sem projeto, recarregar em `/p/:projeto`, link direto para `/equipe/conexoes`. Screenshots em `test-results/homologacao/`.
- [x] **Passo 2:** `pnpm gates --all` (mudou um primitivo de UI usado em várias telas).
- [x] **Passo 3:** chamar o `revisor` com esta história e o diff; dar destino a cada sugestão.
- [x] **Passo 4:** marcar `**Estado:** concluída` aqui e no README; push, PR `feat(nav): menu lateral vira o menu do projeto`, CI verde, comentário de pareceres, merge com squash.
