# Chore 18 — Movimento na troca de rotas

**Estado:** concluída ([PR #149](https://github.com/oabnerwilliam/dotenv/pull/149)) · **Só front** · **Branch:** `chore/18-movimento-entre-rotas` · **Depende de:** [chore 16](16-modal-centralizado.md) · **Tela alterada:** sim (telas de dentro do app) · Pedido do usuário, 2026-12-17.

**História:** Como pessoa que usa o app, quero uma transição suave ao trocar de página, para a navegação parecer contínua.

**Spec:** [movimento no app](../../superpowers/specs/2026-12-17-env-movimento-design.md), "Troca de rotas".

## Como saiu

Onde difere do plano abaixo:

- `PageShownContext` guarda `{ shown, markShown }` em estado, e não um `ref` (o lint não aceita ler ou escrever um `ref` passado por contexto durante a montagem).
- A rolagem usa `getKey` com um prefixo por carregamento da página. Recuperar na montagem uma posição de antes de recarregar chegava numa transição, e os resgates de foco rodavam antes de o menu ser redesenhado.
- O projeto inexistente também passa pelo `PageEnter`.
- Os testes de posição do e2e esperam o movimento terminar (`expectScreenSettled`, em `e2e/support/a11y.ts`).
- As colunas caem em paralelo, com 45ms de defasagem (a fórmula das Restrições); o protótipo fazia uma peça depois da outra na ordem da tela. O usuário viu rodando e preferiu assim.
- A queda também acontece ao **entrar num projeto** (trocar de projeto ou vir das telas da equipe), pedido do usuário depois de ver rodando. O atributo passou a se chamar `data-falling`, e a casca guarda o projeto da última página.

## Decisões (usuário, 2026-12-24)

- Ao trocar de página, só a nova entra: sobe 8px aparecendo; a antiga some na hora. Escolhido num protótipo que comparava com "a antiga sai, depois a nova entra".
- Na **primeira abertura**, os elementos caem um atrás do outro (título, colunas, cards, linhas). Escolhido no mesmo protótipo, entre quatro opções.
- Só dentro do app (board, Histórico, Configurações, equipe). A nav e o menu lateral ficam parados.
- Página nova começa no topo; o "Voltar" do navegador devolve a rolagem de onde a pessoa estava.

## Arquitetura

- **Troca:** um componente, `PageEnter` (`app/layout/`), anima **quando é montado**, com `motion`. Não observa o endereço nem usa `key`: o `PageChunk` já recria a tela a cada caminho, o `ProjectScope` recria ao trocar de projeto, e abrir um ambiente não remonta o board.
- **Queda:** só CSS. A primeira página leva `data-first-open` e as peças levam `data-fall`. A animação começa quando o elemento entra no documento, então os cards caem quando os dados chegam. A marca sai quando não há mais nada carregando, para um card que muda de coluna não cair de novo.
- **Rolagem:** `<ScrollRestoration />` do react-router na casca; abrir e fechar um ambiente usam `preventScrollReset`.

## Restrições

- Troca: desloca **8px**; **250ms** `[0.33, 1, 0.68, 1]` (a `ENTER` do modal).
- Queda: de **-28px** e invisível; **380ms** `cubic-bezier(.34,1.4,.64,1)`; **45ms** entre uma peça e a seguinte, no máximo **12** passos (lista longa não demora mais que uma curta). A marca sai **1200ms** depois de `useIsFetching()` chegar a 0.
- O atraso de uma peça é a posição do grupo (coluna, painel) mais a dela entre as irmãs.
- Esqueleto de carregamento (`[aria-busy]`) não cai.
- `prefers-reduced-motion`: nada anima (a regra global cobre a queda; o `PageEnter` trata a troca). A rolagem não muda.
- Nenhum `<style>` novo (CSP). Nenhum arquivo do build acima de 500 KB.
- Não muda rotas, textos, ações nem destino do foco.

## O que mais pode quebrar (cada um tem teste)

1. Card que muda de coluna, linha nova ou "Atualizar o board" depois da abertura: nada cai de novo.
2. Cliques seguidos no menu, inclusive durante a queda: a última página fica inteira visível.
3. Formulário com alteração não salva: "Continuar editando" não reanima, não rola e não perde o digitado.
4. Mudar só a busca do endereço (`destaque`, `acao`, filtros do Histórico) ou abrir e fechar um ambiente: nada anima nem rola.
5. A conferência de contraste (axe) no e2e rodar com peças ainda translúcidas e falhar às vezes.

## Tarefas

### 1. A página entra ao trocar de rota

**Arquivos:** criar `apps/web/src/app/layout/PageEnter.tsx` e `__tests__/PageEnter.test.tsx`; modificar `lib/motion.ts`, `app/layout/AppShell.tsx`, `app/layout/PageChunk.tsx` (não nas telas `frame="auth"`), `app/router.tsx` (o board) e `pages/HomePage.tsx` (o estado "Nenhum projeto ainda").

**Produz:**
- `pageMotion` em `lib/motion.ts`: `initial: { opacity: 0, y: 8 }`, `animate: { opacity: 1, y: 0, transition: ENTER }`, sem `exit`.
- `PageShownContext: Context<RefObject<boolean> | null>` (a casca o provê: já mostrou alguma página?) e `PageEnter({ children })`: um `m.div` com `data-page-enter` e `flex w-full flex-col gap-5` (o espaçamento que a casca dá hoje), dentro de `LazyMotion features={domAnimation}`. Sem o contexto, na primeira página ou com movimento reduzido: `initial={false}`.

- [x] Testes, com `renderApp`, lendo o `style.opacity` do `[data-page-enter]`; ver falhar:
  - `a primeira página aberta não usa a entrada da troca` (`'1'`).
  - `ao ir para outra página, ela entra a partir de invisível` (< 0.5 logo após o clique em "Histórico", depois `'1'`).
  - `trocar de projeto também anima`.
  - `abrir e fechar um ambiente não anima o board` (o mesmo elemento, sempre `'1'`).
  - `mudar só a busca do endereço não anima`.
  - `com movimento reduzido nasce visível`.
  - `cliques seguidos terminam na última página, visível`.
  - `continuar editando mantém a página e o que foi digitado, sem animar de novo`.
- [x] Implementar; ver passar; commit `feat(web): a página entra ao trocar de rota`.

### 2. Elementos caindo na primeira abertura

**Arquivos:** `PageEnter.tsx` e o teste; `index.css` (keyframes `fall` e os atrasos); `data-fall` em `app/layout/PageHeader.tsx`, `components/ui/Panel.tsx`, `components/ui/EmptyState.tsx`, `features/board/` (`StatusLine`, `EnvColumn`, `EnvCard`), `features/history/` (filtros e linhas) e nas linhas das listas de `features/settings/` (ambientes e serviços), `features/members/` (pessoas, pedidos e convites) e `features/connections/`; `e2e/shell.spec.ts` e `e2e/support/a11y.ts`.

**Consome:** o `PageEnter` da tarefa 1. Na primeira página, o elemento ganha `data-first-open` enquanto a janela de abertura está aberta (sem remontar ao sair).

- [x] Testes de unidade; ver falhar:
  - `a primeira página aberta é marcada como abertura`; `a marca sai depois de tudo carregar`.
  - `a página seguinte não é marcada`.
  - `cards do board e linhas do Histórico são peças` (`data-fall`), e o esqueleto fica sob `aria-busy`.
- [x] e2e, ver falhar: `na primeira abertura os cards caem` (`animation-name: fall`); `depois, um card que muda de coluna não cai`; `com movimento reduzido nada cai`.
- [x] `seriousViolations` espera as animações que terminam (`document.getAnimations()`, sem as repetidas), além do diálogo.
- [x] Implementar; ver passar; commit `feat(web): elementos caem na primeira abertura`.

### 3. Rolagem: topo na página nova, posição no Voltar

**Arquivos:** `app/layout/AppShell.tsx`, `features/board/BoardPage.tsx` (link "Reservar", fechar o modal e o redirecionamento do ambiente inexistente), `features/board/EnvCard.tsx`; `app/layout/__tests__/AppShell.test.tsx`; `e2e/shell.spec.ts`.

- [x] Testes, espiando `window.scrollTo`; ver falhar:
  - `página nova começa no topo` (`0, 0`).
  - `voltar recupera a posição em que a pessoa estava`.
  - `abrir e fechar um ambiente, e mudar a busca, não rolam` (inclui o link direto, que fecha com `replace`).
- [x] e2e, com o `longPage`: rolar o board, ir ao Histórico (topo, nav à vista), voltar (mesma posição); abrir e fechar um card no meio da página (posição igual).
- [x] Implementar; ver passar; commit `feat(web): rolagem na troca de página`.

### 4. Documentos e conferência

**Arquivos:** `docs/design/docs/DESIGN.md` ("Movimento": troca de página, primeira abertura e o primeiro parágrafo); esta história e os índices do backlog.

- [x] Atualizar `DESIGN.md`; commit `docs(design): movimento das páginas`. As telas estáticas de `docs/design/screens/` não mudam: o desenho parado é o mesmo.
- [x] `pnpm gates --all` (mexe na moldura de todas as telas).
- [x] No navegador, 1280px e 375px, só teclado e com movimento reduzido: cada tela como primeira abertura (inclusive link direto para um ambiente), menu, voltar e avançar, rede lenta, recarregar no meio. Capturas em `test-results/homologacao/`.
- [x] `revisor`, correções e PR.
