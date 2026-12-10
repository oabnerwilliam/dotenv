# Navegação 01 — Casca fixa e menu lateral redimensionável

**Estado:** concluída · **Branch:** `feat/nav-01-casca-fixa` · **Depende de:** nada da pasta (as outras dependem desta) · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §3 · **Tela:** alterada (casca inteira) · **Origem:** pedido do usuário em 2026-12-10

Como membro, quero que o menu lateral e a nav do topo não dependam do tamanho da página, e poder alargar o menu, para ter sempre à vista o "Recolher" e o resto do menu, e adaptar a largura ao meu gosto.

## Por que

Numa página longa (Configurações), a casca rola junto: o menu lateral cresce até o fim da página e o "Recolher" fica lá embaixo. A nav também ocupa espaço o tempo todo. Esta história prende o menu na janela, faz a nav sumir ao rolar para baixo e voltar ao rolar para cima, e deixa a pessoa arrastar a borda do menu.

## Decisões do usuário (2026-12-10)

- Nem a nav nem o menu usam `position: fixed`: continuam no layout (`sticky`), para o conteúdo nunca ficar por baixo.
- Nav: some ao rolar para baixo, volta ao rolar para cima. Menu lateral: preso na altura da janela, com o rodapé sempre à vista.
- Menu redimensionável arrastando a borda; o conteúdo muda de largura junto. Limites **244px a 360px**.
- Alça de ~**12px**, exceção à regra de 44px, com equivalente completo por teclado.
- Tela estreita: menu empilhado e não fixo; só a nav esconde e volta.
- Com `prefers-reduced-motion`, a nav não esconde.

## Como está hoje

- `AppShell` (`flex min-h-dvh flex-col`): `TopNav` (`<header>` sem fundo, não fixo) e, abaixo, `div.flex.md:flex-row` com `SideNav` e `<main>`.
- `SideNav`: dois desenhos, `ExpandedSideNav` (`md:w-sidebar` = 244px, token `--spacing-sidebar`) e `CollapsedSideNav` (`w-sidebar-collapsed` = 68px); a escolha fica em `useSidebar` (Zustand, `localStorage` chave `env.sidebar`, forma `{ choice }`).
- Sobreposições: `Backdrop` `z-30`, menus Radix `z-40`, `.scanline` `z-50`.
- Não há `sticky`, `scroll-padding` nem `h-dvh` em nenhum outro ponto da interface.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** menu e nav presos sem cobrir o conteúdo, nav que some e volta, menu redimensionável com largura guardada.

**Arquitetura:** `position: sticky` nos dois. Uma regra pura (`nextBarState`) decide quando a nav some; um hook (`useShellBar`) liga a regra ao scroll, mede a nav e publica duas variáveis de CSS em `<html>` (`--nav-height`, `--nav-offset`) que o menu usa para saber onde gruda e quanta altura tem. A largura do menu é mais um campo do store do menu (`width`) e uma alça (`SidebarResizer`) que a altera.

**Tecnologias:** React 19, Tailwind v4, Zustand (persist), Vitest + Testing Library (jsdom 26), Playwright.

### Restrições globais (valem para todas as tarefas)

- Limites da largura do menu: mínimo **244** (= padrão, token `--spacing-sidebar`), máximo **360**; menu recolhido continua em **68px** e não tem alça; corte da tela estreita em **768px** (`max-md:`).
- Alça: área de ~12px; `role="separator"`, `aria-orientation="vertical"`, nome acessível **"Largura do menu lateral"**; setas ±**16**px, com Shift ±**64**px; `Home` = mínimo, `End` = máximo; duplo clique = padrão (244).
- Armazenamento: a mesma chave `env.sidebar`, pelo `safeStorage` de hoje; largura só vale se for inteira e dentro dos limites, senão volta ao padrão.
- Nav: some só abaixo da posição da própria altura; limite de rolagem para esconder ou mostrar: **12px** de movimento na mesma direção; nunca some com foco dentro dela; com `prefers-reduced-motion` não some e não tem transição.
- Só tokens (nenhum hex solto); interface em pt-BR; testes em `__tests__/`; ícones com `aria-hidden`; dados fictícios.
- Sem `position: fixed` para a nav nem para o menu.
- **O menu nunca passa por cima da nav:** com a nav visível, o topo do menu é a base dela; escondida, o menu usa a janela toda. A nav é `z-20` e o menu e a alça ficam abaixo (sem `z-index` no `<aside>`; a alça `z-10` vale só dentro dele). Nav e menu animam juntos, mesma duração e mesma curva (`duration-200`).

### Foco da revisão (o que a spec implica e nenhuma tarefa testaria por acaso)

1. **Tab vindo do conteúdo para uma nav escondida:** o controle focado tem de ficar visível (a nav volta). Teste na tarefa 3 e no e2e.
2. **Foco levado por programa** (o `h1` depois de navegar ou do resgate de foco) **não pode ficar sob a nav**: `scroll-padding-top` no `html`. Conferência no e2e (tarefa 8).
3. **Menu com muitos projetos ou grupos abertos:** o miolo rola por dentro, o "Recolher" não sai da tela e o contorno de foco dos itens não é cortado nas bordas da região rolável. e2e com 375×667 e com janela baixa (desktop, altura 400).
4. **Valor ruim no `localStorage`** (`"abc"`, `NaN`, `-5`, `99999`, decimal) → padrão; armazenamento bloqueado → vale só na sessão. Teste na tarefa 5.
5. **Arraste interrompido** (`pointercancel`, soltar fora da janela, troca para tela estreita no meio) não deixa o cursor `col-resize` nem a seleção de texto desligados. Teste na tarefa 7.

---

### Tarefa 1: Design e documentação

Pelo fluxo do projeto, o desenho vem antes do código. A mudança visual é pequena (alça, sombra do menu preso) e o comportamento é novo: anexar screenshots no PR; só volta ao usuário se aparecer algo fora dos tokens.

**Arquivos:**
- Criar: `docs/design/screens/App-Casca-Menu-Largo.html` (menu arrastado a 360px, com a alça em foco), `docs/design/screens/App-Casca-Nav-Escondida.html` (página rolada, nav fora da tela, menu usando a janela inteira).
- Modificar: `docs/design/screens/App-Casca-Menu-Aberto.html` e `App-Casca-Nomes-Longos.html` só se a alça ou o corte do miolo aparecerem neles.
- Modificar: `docs/design/docs/SCREENS.md` ("Casca e projetos" > "Larguras" e "Casca": menu preso, nav que some e volta, alça, limites, teclado, guardado), `docs/design/docs/DESIGN.md` (linhas da nav e do menu lateral), `docs/design/docs/COMPONENTS.md` (`SidebarResizer`).

- [x] **Passo 1:** ler `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`, `tokens.css` e `App-Casca-*` antes de desenhar.
- [x] **Passo 2:** desenhar as duas telas novas, desktop e 375px, só com tokens existentes; a alça mostra os estados repouso, hover, foco e arraste (linha de 1px em `line-strong`, `accent` em hover, foco e arraste).
- [x] **Passo 3:** escrever em `SCREENS.md` as regras do desenho (valores das restrições globais acima, mais: "a nav ganha fundo `bg`, para o conteúdo não aparecer por baixo", e o menu preso com a mesma borda e fundo de hoje).
- [x] **Passo 4:** `pnpm lint` (inclui a varredura de neutralidade dos HTMLs) sem erro.

### Tarefa 2: A regra de quando a nav some (função pura)

**Arquivos:**
- Criar: `apps/web/src/lib/shellBar.ts`
- Teste: `apps/web/src/lib/__tests__/shellBar.test.ts`

**Interfaces:**
- Produz:
  ```ts
  export const BAR_THRESHOLD = 12;
  export type BarState = { hidden: boolean; dir: 'up' | 'down' | null; anchor: number; last: number };
  export const initialBarState: BarState; // { hidden: false, dir: null, anchor: 0, last: 0 }
  export function nextBarState(state: BarState, y: number, barHeight: number): BarState;
  ```

- [x] **Passo 1: testes que falham.** Um auxiliar `parado(y, hidden = false)` devolve `{ hidden, dir: null, anchor: y, last: y }` (a pessoa parada em `y`), e `rolar(estado, ys)` aplica `nextBarState` em cada posição, com `barHeight = 64`. Partir de `initialBarState` não serve: um salto de 0 a 100 na primeira amostra já passa de 12px e esconde, o que é correto, mas não mede o limite.
  - `nunca some perto do topo`: de `parado(0)`, `y = 10, 40, 64` → `hidden` sempre `false`.
  - `some com 12px para baixo, não com 11`: de `parado(100)`, `105, 111` → `false`; depois `112` → `true`.
  - `volta com 12px para cima`: de `parado(320, true)`, `315, 309` → ainda `true`; `308` → `false`.
  - `tremor não pisca`: de `parado(500, true)`, `497, 500, 498, 500` → continua `true`.
  - `mudança de direção recomeça a conta`: de `parado(300)`, `308, 300, 308, 300` → nunca some.
  - `no topo sempre mostra`: de `parado(500, true)`, `y = 30` → `hidden: false`.
  - `y igual não muda nada`: `nextBarState(s, s.last, 64)` devolve o mesmo `hidden` e `anchor`.
- [x] **Passo 2:** rodar `pnpm --filter @env/web exec vitest run src/lib/__tests__/shellBar.test.ts` e ver falhar.
- [x] **Passo 3: implementar** `nextBarState`: se `y <= barHeight`, devolve `{ hidden: false, dir: null, anchor: y, last: y }`; senão calcula a direção (`y > last` desce, `y < last` sobe, igual mantém `dir`); quando a direção muda, `anchor = last`; desce e `y - anchor >= BAR_THRESHOLD` → `hidden: true`; sobe e `anchor - y >= BAR_THRESHOLD` → `hidden: false`; senão mantém `hidden`.
- [x] **Passo 4:** rodar o teste e ver passar.
- [x] **Passo 5:** commit `feat(web): regra de quando a nav do topo some ao rolar`.

### Tarefa 3: O hook da casca fixa

**Arquivos:**
- Criar: `apps/web/src/lib/useShellBar.ts`, `apps/web/src/lib/usePrefersReducedMotion.ts`
- Modificar: `apps/web/src/test/matchMedia.ts` (o simulador passa a responder também a `(prefers-reduced-motion: reduce)`; exportar `setReducedMotion(value: boolean)`; `setup.ts` zera os dois no `afterEach`)
- Teste: `apps/web/src/lib/__tests__/useShellBar.test.tsx`

**Interfaces:**
- Consome: `nextBarState`, `initialBarState` (tarefa 2).
- Produz:
  ```ts
  export function usePrefersReducedMotion(): boolean;
  export function useShellBar(): {
    ref: RefObject<HTMLElement | null>;      // vai no <header>
    hidden: boolean;
    focusProps: { onFocusCapture(): void; onBlurCapture(event: FocusEvent): void }; // espalhar no <header>
  };
  ```
  Efeitos: escuta `scroll` na `window` (passivo) e aplica `nextBarState(state, window.scrollY, altura)`; mede `ref.current.offsetHeight` na montagem e a cada redimensionamento (`ResizeObserver`); grava em `document.documentElement.style` `--nav-height` (`"<altura>px"`) e `--nav-offset` (`"0px"` se `hidden`, senão a altura) e remove as duas ao desmontar. `hidden` é sempre `false` com `usePrefersReducedMotion()` ou com foco dentro do header; o foco entrando num controle escondido mostra a nav.

- [x] **Passo 1: testes que falham** (componente de teste mínimo que usa o hook num `<header>` com um `<button>`; simular rolagem com `Object.defineProperty(window, 'scrollY', { value, configurable: true })` seguido de `window.dispatchEvent(new Event('scroll'))` dentro de `act`; altura da nav via `Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 64 })`):
  - `esconde ao rolar para baixo e volta ao rolar para cima` (`hidden` vira `true` em `y = 200` depois de `y = 100`, e `false` ao subir 12px).
  - `publica --nav-height e --nav-offset em <html>` (`64px`/`64px` visível; `64px`/`0px` escondida) e `remove as duas ao desmontar`.
  - `não esconde com o foco dentro da nav`: foco no botão, rolar para baixo → `hidden` continua `false`.
  - `foco num controle da nav escondida mostra a nav`: esconder, depois `focus()` no botão → `hidden: false`.
  - `com movimento reduzido nunca esconde` (`setReducedMotion(true)`).
- [x] **Passo 2:** rodar e ver falhar.
- [x] **Passo 3: implementar** os dois hooks e a extensão do simulador. `usePrefersReducedMotion` segue o desenho de `useIsNarrow` (`useSyncExternalStore` com `matchMedia`). Só chamar `setState` quando `hidden` mudar (não a cada evento de rolagem).
- [x] **Passo 4:** rodar e ver passar; rodar também `useSidebar.test.ts` e `SideNav.test.tsx` (o simulador mudou).
- [x] **Passo 5:** commit `feat(web): hook da nav que some ao rolar`.

### Tarefa 4: Casca presa (nav sticky, menu sticky com rolagem interna)

**Arquivos:**
- Modificar: `apps/web/src/app/layout/TopNav.tsx`, `apps/web/src/app/layout/AppShell.tsx`, `apps/web/src/app/layout/SideNav.tsx`, `apps/web/src/index.css`
- Teste: `apps/web/src/app/layout/__tests__/AppShell.test.tsx` (acrescentar), `apps/web/src/app/layout/__tests__/SideNav.test.tsx` (acrescentar)

**Interfaces:** consome `useShellBar` (tarefa 3). `TopNav` ganha as props `barRef` e `hidden` e espalha `focusProps`, ou chama o hook dentro de `AppShell` e passa o que precisa (decisão de quem implementa; o `<header>` recebe `ref`, `data-hidden` e os `focusProps`).

- [x] **Passo 1: testes que falham** (em `AppShell.test.tsx`, entrando como membro como os testes de hoje):
  - `a nav carrega data-hidden e o muda ao rolar`: o `banner` começa sem `data-hidden="true"`; rolar para baixo 200px (após 100) → `data-hidden="true"`; subir → some o atributo.
  - `o foco na nav a mantém visível` (Tab até o botão "Alternar menu lateral" com a nav escondida → `data-hidden` ausente).
  - `a nav não some em tela larga com movimento reduzido`.
  - Em `SideNav.test.tsx`: `o rodapé do menu (Recolher) fica fora da região que rola`: a `nav` "Projetos" está dentro de um elemento com `data-scroll-region`, e o botão "Recolher menu lateral" não; o mesmo no recolhido (`Expandir menu lateral`).
- [x] **Passo 2:** rodar e ver falhar.
- [x] **Passo 3: implementar:**
  - `TopNav`: `<header>` ganha `sticky top-0 z-20 bg-bg`, `transition-transform duration-200 motion-reduce:transition-none` e `data-[hidden=true]:-translate-y-full`; `ref`, `data-hidden` e `focusProps` vêm do hook.
  - `index.css`: `html { scroll-padding-top: calc(var(--nav-height, 4rem) + 1rem); }`.
  - `ExpandedSideNav` e `CollapsedSideNav` (a partir de `md`): `md:sticky md:top-(--nav-offset) md:self-start md:h-[calc(100dvh-var(--nav-offset))] md:transition-[top,height] motion-reduce:transition-none`; abaixo de `md` continuam como hoje (empilhados, não presos).
  - Dentro de cada um, o miolo (a `nav` de projetos e, no recolhido, as duas listas) vai numa caixa `data-scroll-region` com `min-h-0 flex-1 overflow-y-auto overscroll-contain -mx-1 px-1` (o espaço lateral evita cortar o contorno de foco); o bloco da equipe fica acima (`shrink-0`) e o botão Recolher/Expandir abaixo (`shrink-0`, sem `mt-auto` aqui: o `flex-1` do miolo já o empurra para a base).
- [x] **Passo 4:** rodar os testes de `app/layout` e ver passar; `pnpm --filter @env/web typecheck`.
- [x] **Passo 5:** commit `feat(web): nav e menu lateral presos na janela`.

### Tarefa 5: A largura do menu no store

**Arquivos:**
- Modificar: `apps/web/src/lib/useSidebar.ts`
- Teste: `apps/web/src/lib/__tests__/useSidebar.test.ts` (acrescentar; atualizar a expectativa de "alternar grava a escolha", que passa a ser `{ state: { choice: 'collapsed', width: null }, version: 0 }`)

**Interfaces:**
- Produz (no mesmo arquivo):
  ```ts
  export const SIDEBAR_MIN = 244;
  export const SIDEBAR_MAX = 360;
  export const CONTENT_MIN = 480; // o conteúdo nunca fica menor que isto, em px
  export function sidebarMaxFor(viewport: number): number; // max(SIDEBAR_MIN, min(SIDEBAR_MAX, viewport - CONTENT_MIN))
  export function clampSidebarWidth(width: number, viewport: number): number; // inteiro entre SIDEBAR_MIN e sidebarMaxFor(viewport)
  // useSidebar() passa a devolver também:
  //   width: number            (a salva, ou SIDEBAR_MIN)
  //   setWidth(width: number | null): void   (null volta ao padrão)
  ```
  O estado guardado vira `{ choice, width: number | null }`; o `merge` só aceita `width` inteiro entre `SIDEBAR_MIN` e `SIDEBAR_MAX`, senão `null`.

- [x] **Passo 1: testes que falham:** `largura grava e vale numa nova carga` (300 → recarrega → 300); `valor inválido volta ao padrão` com `it.each` sobre `"abc"`, `NaN`, `-5`, `99999`, `300.5`, `100`, `null`, `{}`; `armazenamento bloqueado não derruba` (reaproveitar o padrão do teste de hoje); `recolher e expandir não apagam a largura`; `clampSidebarWidth` (`(100, 1280) → 244`, `(999, 1280) → 360`, `(300, 1280) → 300`, `(360, 800) → 320`, `(360, 700) → 244`); `setWidth(null)` apaga.
- [x] **Passo 2:** rodar e ver falhar.
- [x] **Passo 3: implementar** no store atual, `partialize` e `merge` incluindo `width`.
- [x] **Passo 4:** rodar e ver passar (inclui os testes antigos do arquivo).
- [x] **Passo 5:** commit `feat(web): largura do menu lateral no store`.

### Tarefa 6: A alça, por teclado e leitor de tela

**Arquivos:**
- Criar: `apps/web/src/app/layout/SidebarResizer.tsx`
- Teste: `apps/web/src/app/layout/__tests__/SidebarResizer.test.tsx`

**Interfaces:**
- Consome: `SIDEBAR_MIN`, `SIDEBAR_MAX`, `clampSidebarWidth` (tarefa 5).
- Produz:
  ```ts
  type SidebarResizerProps = {
    width: number;                       // a largura atual, já limitada
    max: number;                         // sidebarMaxFor(janela), para aria-valuemax
    onChange(width: number): void;       // a cada passo de teclado ou movimento do arraste
    onCommit(width: number): void;       // quando termina (soltar o botão, tecla, duplo clique)
    onReset(): void;
  };
  export function SidebarResizer(props: SidebarResizerProps): JSX.Element;
  ```
  Desenho: `div` posicionado na borda direita do menu (`absolute inset-y-0 -right-1.5 w-3`, `z-10`, `cursor-col-resize`, `touch-none`), com a linha de 1px dentro; `role="separator"`, `aria-orientation="vertical"`, `aria-label="Largura do menu lateral"`, `aria-valuenow/min/max`, `tabIndex={0}`.

- [x] **Passo 1: testes que falham:** `expõe separador com nome e valores` (`aria-valuenow=244`, `min=244`, `max=360`); `seta direita aumenta 16 e a esquerda diminui` (com `onChange` e `onCommit` chamados com 260 e depois 244); `Shift+seta move 64`; `não passa dos limites` (`End` → 360, `Home` → 244, seta esquerda no mínimo continua 244); `duplo clique restaura o padrão` (`onReset`); `é focável por Tab`.
- [x] **Passo 2:** rodar e ver falhar.
- [x] **Passo 3: implementar** o componente (teclado e `onDoubleClick`; o arraste vem na tarefa 7).
- [x] **Passo 4:** rodar e ver passar.
- [x] **Passo 5:** commit `feat(web): alça do menu lateral, por teclado`.

### Tarefa 7: Arraste e ligação ao menu

**Arquivos:**
- Modificar: `apps/web/src/app/layout/SidebarResizer.tsx`, `apps/web/src/app/layout/SideNav.tsx`
- Teste: `SidebarResizer.test.tsx` (acrescentar), `SideNav.test.tsx` (acrescentar)

**Interfaces:** consome `useSidebar().width/setWidth`, `sidebarMaxFor`, `useIsNarrow`. No `ExpandedSideNav`: a largura entra como variável `--sidebar-width` no `style` do `<aside>` e a classe de largura vira `md:w-[min(var(--sidebar-width,var(--spacing-sidebar)),calc(100vw-480px))] md:min-w-sidebar` (o `min()` protege o conteúdo quando a janela encolhe depois de o menu ter sido alargado); o `<aside>` ganha `relative`. A alça só é desenhada com `!narrow`. Durante o arraste a largura vive em estado local (`dragWidth`); só ao soltar vai ao store (`setWidth`), para gravar uma vez.

- [x] **Passo 1: testes que falham:**
  - Arraste (com `fireEvent.pointerDown/pointerMove/pointerUp` no separador, `pointerId: 1`, `button: 0`, `clientX`): descer em `clientX = 244`, mover para `300` → `onChange(300)`, soltar → `onCommit(300)`; mover para `900` → limitado a `360`; `pointerCancel` termina como soltar sem repetir o commit.
  - `não deixa o cursor nem a seleção presos` (foco do risco 5): durante o arraste `document.body.style.userSelect === 'none'` e `cursor === 'col-resize'`; depois de soltar, depois de `pointercancel` e ao desmontar no meio do arraste, voltam a `''`.
  - `SideNav`: com menu aberto em tela larga existe o separador "Largura do menu lateral"; recolhido, não; em tela estreita (`setNarrow(true)`), não; aplicar `ArrowRight` deixa `--sidebar-width: 260px` no `<aside>` e a largura sobrevive à troca recolher → expandir.
  - `largura salva de 360 numa janela de 800 é limitada`: `aria-valuemax` = `320` (`window.innerWidth = 800`).
- [x] **Passo 2:** rodar e ver falhar.
- [x] **Passo 3: implementar** o arraste (`setPointerCapture`, `button === 0`, cálculo `startWidth + (clientX − startX)` limitado por `clampSidebarWidth`, limpeza em um `useEffect` de desmontagem) e a ligação no `SideNav`. Estilos de repouso, hover, foco e arraste como o desenho da tarefa 1.
- [x] **Passo 4:** rodar `pnpm --filter @env/web test` (todos os de `app/layout` e `lib`) e ver passar; `typecheck` e `lint`.
- [x] **Passo 5:** commit `feat(web): menu lateral redimensionável`.

### Tarefa 8: Ponta a ponta e conferência no navegador

**Arquivos:**
- Criar: `e2e/shell.spec.ts`
- Referência: `e2e/projects.spec.ts` (login, `resetDb`, helpers `sidebar`, `button`), `e2e/support/seed.ts`, `e2e/support/a11y.ts`

- [x] **Passo 1: escrever o spec** (página longa: Configurações com ambientes semeados suficientes para passar de 3 telas de altura; desktop 1280×720 e celular 375×667):
  - `o Recolher continua à vista numa página longa`: rolar com `page.mouse.wheel(0, 2000)`; `button('Recolher menu lateral')` `toBeInViewport()`.
  - `a nav some ao rolar para baixo e volta ao rolar para cima` (`data-hidden`, e `boundingBox().y + height <= 0` quando escondida).
  - `Tab com a nav escondida mostra a nav` (foco no botão "Alternar menu lateral", `toBeInViewport()`).
  - `o título focado por programa não fica sob a nav` (navegar pelo menu para outra página já rolada e conferir que o `h1` tem `boundingBox().y >= alturaDaNav`).
  - `o menu nunca fica sob a nav`: com a nav visível, `aside.boundingBox().y >= header.boundingBox().y + header.boundingBox().height`; com ela escondida, `aside.boundingBox().y` é 0; ao voltar (esperar o fim da transição), de novo abaixo da nav.
  - `janela baixa (1280×400) com projetos de sobra`: o miolo rola e o Recolher continua à vista.
  - `arrastar a borda alarga o menu e estreita o conteúdo`: `mouse.move` até a borda, `down`, `move +100`, `up`; a largura do `complementary` aumenta ~100px e `main.boundingBox().x` ≥ borda direita do menu (sem sobreposição); passar de 360 não passa de 360; recarregar mantém; duplo clique volta a 244; seta direita pelo teclado move 16.
  - `a 375px`: a alça não existe e o menu rola com a página, mas a nav some e volta.
  - `expectAccessibleScreen` (axe) com o menu largo e com a nav escondida.
- [x] **Passo 2:** `pnpm test:e2e -- e2e/shell.spec.ts` e ver passar.
- [x] **Passo 3: usar o app no navegador** (CLAUDE.md, passo 5), desktop e 375px, só com teclado, tentando quebrar: rolar rápido e inverter, abrir o menu do avatar e o seletor de projeto com a página rolada, abrir o drawer de um ambiente, recarregar no meio, zoom do navegador a 200%, janela redimensionada com o menu alargado; screenshots em `test-results/homologacao/`.
- [x] **Passo 4:** commit `test(e2e): casca fixa e menu redimensionável`.

### Entrega

- [x] `pnpm gates --all` (a casca toca `index.css`, `useSidebar` e o simulador de `matchMedia`, que vive em `apps/web/src/test/`: roda tudo).
- [x] Chamar o `revisor` com a história e o diff; corrigir; destino a cada sugestão (CLAUDE.md).
- [x] Push, PR `feat(nav): casca fixa e menu lateral redimensionável` com comentário de pareceres e as screenshots; marcar a história como concluída e o README da pasta; merge com squash depois do CI verde.

## Ajustes na implementação

- **Foco que segura a nav:** só o foco de teclado (`:focus-visible`). Com qualquer foco, um clique ou toque na nav (botão do menu, avatar, seletor) a deixava presa até a pessoa clicar em outro lugar. O `onFocusCapture` passa a receber o evento.
- **Sem `overscroll-contain` no miolo, e rolagem interna só a partir de `md`:** no Chrome, uma caixa `overflow: auto` com `overscroll-behavior: contain` prende a roda do mouse mesmo sem ter o que rolar; em tela estreita (e com o menu curto no desktop) a página não rolava com o mouse sobre o menu. A rolagem chega à página quando o miolo acaba, como em qualquer caixa rolável.
- **Foco da alça:** sem o anel global (numa faixa de 12px ele virava três linhas); a linha engrossa para 3px em `accent`.
- **Arraste e `lostpointercapture`:** soltar, cancelar e perder a captura terminam o arraste uma vez só.
- **Testes de arraste:** o jsdom 26 não tem `PointerEvent`; os testes criam o evento a partir de `MouseEvent`, em vez de um polyfill global que poderia mudar o comportamento do Radix nos outros testes.
- **Alça escondida também por CSS na tela estreita** (`max-md:hidden`): ao estreitar a janela, ela passava 6px da borda por um instante, antes do React desmontá-la (o e2e de nomes longos pegou no CI).
- **Pedido do usuário depois do PR aberto (2026-12-10):** a nav demora mais para sumir: **48px** para baixo (`BAR_HIDE_THRESHOLD`) e continua voltando com 12px para cima (`BAR_SHOW_THRESHOLD`). A linha de acento passou para dentro da nav: fora dela, rolava embora e somava 2px à altura da página, o que criava rolagem numa página que cabia na janela.
- **Ordem do Tab:** a alça entra depois do "Recolher" (teste da casca atualizado).
- **Da revisão:** folga de 4px nas quatro bordas do miolo rolável (o anel de foco era cortado em cima e embaixo); arraste interrompido pela tela estreita, com o menu aberto por escolha, descarta a largura do arraste; um clique sem mover não regrava a largura; teclas com Alt, Ctrl ou Meta ficam com o navegador; `aria-valuetext` em pixels; `--nav-offset` com reserva de `4rem` e medida antes da pintura (`useLayoutEffect`).

## Limites conhecidos (a registrar no PR)

- A nav usa o deslocamento visual (`translate`) para sumir: um leitor de tela continua alcançando-a, de propósito.
- Não há "arrastar para recolher": recolher continua sendo só o botão.
- A largura é por navegador (`localStorage`), não por conta.
- Redimensionar a janela também anima a altura do menu (a mesma transição de 200ms da nav).
- O `min()` em CSS protege o conteúdo ao encolher a janela, mas a largura guardada não é reescrita; ao voltar a uma janela grande, ela reaparece.

## Critérios de aceite

- [x] Numa página longa, o "Recolher" e o resto do menu continuam à vista; o miolo rola por dentro quando não cabe.
- [x] A nav some ao rolar para baixo e volta ao rolar para cima; no topo e com foco dentro dela, fica; com movimento reduzido, não some.
- [x] Nem a nav nem o menu cobrem o conteúdo, em nenhuma largura; e o menu nunca fica por cima da nav: começa abaixo dela quando ela está visível e ocupa a janela toda só quando ela está escondida.
- [x] Arrastar a borda (e usar o teclado) muda a largura entre 244px e 360px, o conteúdo se ajusta na hora, a largura é lembrada e o duplo clique a restaura.
- [x] O foco levado a um título não fica sob a nav.
- [x] Menu recolhido e tela estreita continuam como antes (sem alça; estreita sem menu preso).
- [x] Portões verdes e parecer do revisor.
