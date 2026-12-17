# Chore 15 — Modal do ambiente no lugar do drawer

**Estado:** concluída ([PR #131](https://github.com/oabnerwilliam/dotenv/pull/131)) · **Branch:** `chore/15-modal-do-ambiente` · **Só front** · **Depende de:** nada · **Spec:** [design de 2026-12-17](../../superpowers/specs/2026-12-17-env-modal-ambiente-design.md) · **Tela:** alterada (painel do ambiente)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (implementação na sessão principal, como manda o `CLAUDE.md`), com o `revisor` no fim. Passos em checkbox (`- [ ]`).

Pedido do usuário em 2026-12-17, à frente da fila de próximas tarefas.

Como membro, quero ver um ambiente num modal largo, em duas colunas, para ler de uma vez o que está ligado a ele e quem está nele.

**Goal:** trocar o `Drawer` do ambiente pelo `EnvModal`, sem perder informação, ação ou estado.

**Architecture:** uma moldura sem regra de negócio (`components/ui/LargeModal`) no lugar do `Drawer`; a composição em `features/environment/EnvModal`, reaproveitando `useEditSession`, `EditForm`, as seções e os modais de ação. Rotas, `?acao=`, API e contrato não mudam.

**Tech Stack:** React, Radix `Dialog`, Tailwind v4, React Query, React Hook Form, Vitest + Testing Library, Playwright.

## Global Constraints

- Só front; nada em `apps/api` nem `packages/shared`.
- Só tokens existentes, mais `--container-modal-lg: 1080px`; sai `--container-drawer`. Nenhum hex solto.
- Alvos ≥ 44px; status nunca só por cor; minúsculas só por classe (`EnvName`); interface em pt-BR; dados fictícios.
- Modal: 1080px, a 40px do topo e 48px de baixo, scrim `.72`, `z-20` (modais de ação em `z-30`); duas colunas a partir de 1024px (`lg`); tela toda abaixo de 768px (`md`).
- O topo fica fixo e o corpo rola por dentro; sem rolagem horizontal em 375px, nem na tabela.
- Nomes: diálogo "Ambiente :nome", corpo "Detalhes do ambiente", botão "Fechar", "Copiar link do ambiente".
- Commits em português, sem `Co-Authored-By`; testes em `__tests__/`.

## Review Focus

1. Nome de ambiente, projeto ou ticket muito longo: quebra no topo e na lateral, sem rolagem horizontal em 375px (e2e, tarefa 3).
2. 50 serviços: o topo e o rodapé de editar ficam à vista; só o corpo rola (tarefas 2 e 3).
3. Janela redimensionada através de 1024px durante a edição: o digitado não se perde, porque o layout muda só por CSS (e2e, tarefa 3).
4. Outra pessoa muda o status com o modal aberto e o botão focado some: o foco vai a "Editar", nunca ao `body` (tarefa 3).
5. Navegador sem área de transferência (sem HTTPS): "Não foi possível copiar o link." (tarefa 6).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `apps/web/src/components/ui/LargeModal.tsx` | moldura: overlay, topo, corpo rolável, rodapé, foco (substitui `Drawer.tsx`) |
| `apps/web/src/features/environment/EnvModal.tsx` | composição e estados (era `EnvironmentDrawer.tsx`) |
| `…/environment/EnvActions.tsx` | os botões por status |
| `…/environment/StatusBadge.tsx` | selo do status |
| `…/environment/EnvSection.tsx` | título de seção (era `DrawerSection.tsx`) |
| `…/environment/DetailsPanel.tsx` | "Detalhes" (substitui `PeopleSection.tsx`) |
| `…/environment/CopyLinkButton.tsx` | copiar o endereço do ambiente |
| `apps/web/src/lib/copyText.ts` | `copyText`, hoje dentro do `CopyButton` |

---

## Tarefa 1: telas (aprovadas antes do código)

**Files:** `docs/design/screens/App-Ambiente.html` (em uso), `-Livre`, `-Reservado`, `-Bloqueado`, `-Divergencia`, `-Editar`; `docs/design/index.html`.

- [x] Desenhar as seis telas, cada uma responsiva (desktop e 375px), no formato das `App-Drawer-*` (CSS embutido, só tokens), com os dados fictícios delas.
- [x] Conferir cada uma no navegador em 1280px, 1024px e 375px, sem rolagem horizontal.
- [x] Ligar as telas no `index.html`.
- [x] **Aprovação do usuário** (2026-12-17).
- [x] Depois de aprovadas, apagar `docs/design/docs/MODAL-AMBIENTE.md` e `docs/design/screens/modal-ambiente.html` (o usuário liberou) e tirar do design de 2026-12-17 os links para eles.
- [x] Commit `docs: design, plano e telas do modal do ambiente`.

## Tarefa 2: `LargeModal`

**Files:** criar `components/ui/LargeModal.tsx` e `components/ui/__tests__/LargeModal.test.tsx`; `apps/web/src/index.css` (token novo).

**Produces:**
```ts
type LargeModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;                 // título sr-only do diálogo
  status?: EnvStatus;            // data-status e gradiente do topo
  header: ReactNode;             // à esquerda do topo
  headerActions?: ReactNode;     // antes do "Fechar"
  children: ReactNode;           // o corpo; as colunas são dele
  footer?: ReactNode;
  footerHidden?: boolean;        // o rodapé continua montado, só para leitor de tela
  form?: boolean;                // corpo sem o grupo focável
  focusOnClose?: (opener: HTMLElement | null) => HTMLElement | null;
  closeRef: RefObject<HTMLButtonElement | null>;
};
```

- [x] **Teste:** portar os de `Drawer.test.tsx` trocando o nome para "Fechar", e acrescentar:
  - `'o foco inicial é o "Fechar", mesmo com ações antes dele'`: com `headerActions={<button>Copiar</button>}`, "Fechar" tem o foco; `Shift+Tab` leva a "Copiar".
  - `'o rodapé fica fora do corpo que rola'`: `group "Detalhes do ambiente"` não contém o botão do rodapé.
  - `'rodapé escondido continua montado'`: com `footerHidden`, o `role="status"` do rodapé existe e o contêiner tem `sr-only`.
- [x] Rodar `pnpm --filter @env/web exec vitest run LargeModal`: falha (módulo não existe).
- [x] **Implementar** sobre `Drawer.tsx`, com `keepOpenForPopup` e `useReturnFocus`; o foco inicial vai por `onOpenAutoFocus` (guardar quem abriu antes), como no `Modal`.
- [x] Rodar de novo: passa.
- [x] Commit `feat(web): moldura de modal largo`.

## Tarefa 3: `EnvModal` no lugar do drawer

**Files:** criar `EnvModal.tsx`, `EnvActions.tsx`, `StatusBadge.tsx`, `EnvSection.tsx`; apagar `EnvironmentDrawer.tsx`, `DrawerSection.tsx`, `components/ui/Drawer.tsx` e o teste dele, `--container-drawer`; renomear o teste para `__tests__/EnvModal.test.tsx`; ajustar `BoardPage.tsx` (import e `closeModal`), `EditForm.tsx`, `pages/dev/Vitrine.tsx`, `e2e/vitrine.spec.ts`, `e2e/board.spec.ts`, `e2e/environment-edit.spec.ts` e os outros e2e que citem o painel.

**Consumes:** `LargeModal`. **Produces:**
```ts
EnvModal(props: EnvModalProps)          // as mesmas props do EnvironmentDrawer de hoje
EnvActions(props: { environment: EnvironmentView; mayRelease: boolean;
  onActionChange: (action: 'reservar' | 'liberar' | 'bloquear') => void;
  onChanged: () => void; onEdit: () => void; editButtonRef: RefObject<HTMLButtonElement | null> })
StatusBadge(props: { status: EnvStatus })   // ponto + "Status: " (sr-only) + STATUS_LABEL
EnvSection(props)                           // as props de DrawerSection
```

O topo é `slug do projeto (mono) › Board › EnvName inline` (`useProject`). No corpo: `EnvName lg` + `Tag`, o selo, as ações, faixa e avisos, "Ligado a", "Serviços", "Pessoas" (até a tarefa 4). Selo e "desde …" ficam no alto da coluna lateral em `lg` e logo abaixo do nome em uma coluna, **sem duplicar o nó no DOM** (grade com áreas). O estado "Ambiente salvo." fica no rodapé, que só aparece editando. Na tela larga, "Salvar alterações" e "Cancelar" não esticam; abaixo de `md`, um por linha. A coluna lateral tem 380px. Editando, a lateral mostra o selo, "editando informações" e "O que você alterar fica marcado como `Manual`." (sai do `EditForm`), e "Pessoas" some com o resto dos detalhes.

- [x] **Testes** em `EnvModal.test.tsx` (trocar "Fechar painel" por "Fechar"; o resto dos casos de abrir, fechar, não encontrado e editar passa sem mudar):
  - `'mostra caminho, nome, tipo, status e desde quando'`: o diálogo contém "atlas", "Board", "Externo", `Status: Em uso` e `desde ${when(statusSince)}`.
  - `it.each` por status, `'as ações de :status'`: nomes dos botões em ordem: livre `['Reservar','Editar','Bloquear']`; uso, por quem pode, `['Liberar','Editar','Bloquear']`; bloqueado `['Desbloquear','Editar']`.
  - `'o status não é clicável'`: nenhum botão com o nome "Em uso".
  - `'o botão focado some numa atualização: o foco vai a Editar'`: focar "Reservar", `board.set` com o ambiente reservado por outra pessoa, `focusTab()`; "Editar" tem o foco.
  - `'editando, a lateral mostra o status e a nota, e Salvar fica fora do corpo'`.
- [x] Rodar `pnpm --filter @env/web exec vitest run EnvModal`: falha.
- [x] **Implementar** e apagar o drawer.
- [x] `pnpm --filter @env/web test`: passa.
- [x] **e2e:** `board.spec` passa a esperar, depois de abrir, o foco em "Fechar", e o Tab em corpo → Liberar → Editar → Bloquear → "Fechar"; `expectNoOverflow` do corpo em 375px continua, com `LONG_NAME`. `vitrine.spec`: botão "Abrir modal largo"; em 375×667 a caixa é `{x:0,y:0,width:375,height:667}`. `environment-edit.spec`: preencher a branch de `batch`, mudar para 375px e voltar, o valor continua.
- [x] `pnpm gates --all`: verde.
- [x] Commit `feat(web): modal do ambiente no lugar do drawer`.

## Tarefa 4: coluna "Detalhes"

**Files:** criar `DetailsPanel.tsx`; apagar `PeopleSection.tsx`; ajustar `LinkedSection.tsx`, `EnvModal.tsx`, `EnvModal.test.tsx`, `__tests__/ticket.test.tsx` se citar "Pessoas".

**Produces:** `DetailsPanel(props: { environment: EnvironmentView; onChanged: () => void })`: região "Detalhes" com uma `dl`, e `data-person="Dev" | "QA"` focável por código.

Linhas na ordem e nas condições da tabela do design ("Coluna lateral"). "Reservado por" e "Bloqueado por" usam `Avatar` com `by.avatarUrl`. "Desde" usa `dataHora(statusSince)` e substitui o "desde …" do topo da lateral. "Último deploy" usa `tempoRelativo(lastDeployAt)` em `<time>` com `title`. A nota final é "Campos editados à mão ficam marcados como Manual e os deploys não os sobrescrevem." "Ligado a" fica com "Ticket", "Status do ticket", "Branch", "Nota da reserva" e "Motivo".

- [x] **Testes:**
  - em uso: detalhes `['Dev','QA','Desde','Último deploy']`; ligado `['Ticket:','Status do ticket:','Branch:']`; "Desde" e "Último deploy" sem `Tag`.
  - reservado: detalhes `['Dev','QA','Reservado por','Expira','Desde','Último deploy']`; "Expira" = `when(expiresAt)` + "Manual", ou "até liberar"; ligado ganha `'Nota da reserva:'`.
  - bloqueado com reserva: `['Dev','QA','Reservado por','Expira','Bloqueado por','Previsão','Desde','Último deploy']`; ligado `[…,'Nota da reserva:','Motivo:']`.
  - previsão nula e `lastDeployAt` nulo: `'—Não informado'`, sem `Tag`.
  - Dev e QA vazios: `'—Não informado'`; os casos de "Restaurar o Dev" continuam passando.
- [x] Rodar: falha. Implementar. Rodar `pnpm --filter @env/web test`: passa.
- [x] Commit `feat(web): pessoas e datas na coluna de detalhes`.

## Tarefa 5: situação dos serviços por extenso

**Files:** `ServicesTable.tsx`, `EnvModal.test.tsx`.

Cabeçalho "Situação"; célula com ícone e "Alinhado", "Diverge" ou "Sem branch". O texto e o cabeçalho são `sr-only lg:not-sr-only` (abaixo de 1024px, só o ícone, como hoje); a coluna alarga para 110px em `lg`.

- [x] **Testes:** colunas `['Serviço','Branch','Deploy','Situação']`; a linha `batch` tem "Diverge" com `sr-only` e `lg:not-sr-only`; `ui` tem "Alinhado"; serviço sem branch, "Sem branch"; validação desligada, três colunas.
- [x] Rodar: falha. Implementar. Rodar: passa. Conferir os e2e que leem "alinhado" ou "diverge".
- [x] Commit `feat(web): situação do serviço por extenso`.

## Tarefa 6: copiar link

**Files:** criar `lib/copyText.ts`, `CopyLinkButton.tsx`, `__tests__/CopyLinkButton.test.tsx`; `CopyButton.tsx` passa a importar `copyText`; `EnvModal.tsx` (`headerActions`).

**Produces:** `copyText(text: string): Promise<boolean>`; `CopyLinkButton(props: { path: string })`, um `IconButton` (`Link`) com `role="status"` que some em 4s.

- [x] **Testes:**
  - `'copia o endereço completo, sem ?acao nem ?destaque'`: com `path="/p/atlas/ambientes/lyra"`, o clipboard recebe `window.location.origin + path` e aparece "Link copiado".
  - `'sem permissão, diz que não copiou'`: `writeText` rejeita; aparece "Não foi possível copiar o link.".
- [x] Rodar: falha. Implementar. Rodar `pnpm --filter @env/web test`: passa (os testes do `CopyButton` junto).
- [x] Commit `feat(web): copiar o link do ambiente`.

## Tarefa 7: documentos, conferência e entrega

- [x] `COMPONENTS.md` ("Drawer" → "EnvModal"), `SCREENS.md` (seção "Board e drawer" e "Responsivo"; as `App-Drawer-*` ficam como referência de textos e estados), `DESIGN.md`, `tokens.css`.
- [x] Histórias [21](../fase-2/21-botao-usar.md), [25](../fase-2/25-deploy-em-ambiente-reservado.md) e [13](../fase-2/13-sync-na-interface.md): "drawer" → "modal do ambiente"; "rodapé" → "ações".
- [x] `chore/README.md` e `backlog/README.md` (resumo, faltam e esta história).
- [x] `pnpm gates --all`: verde.
- [x] Navegador (Playwright), desktop, 1024px e 375px, só teclado: os quatro status, editar (erro, conflito, descartar), 50 serviços, nomes longos, link direto, recarregar no meio, clique duplo; screenshots em `test-results/homologacao/`.
- [x] `revisor` com esta história e o diff; destinar cada sugestão.
- [x] PR `chore: troca o drawer do ambiente por um modal`, CI verde, merge com squash, estado **concluída**.
