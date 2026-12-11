# Navegação 02 — Configurações em subpáginas

**Estado:** concluída (plano aprovado em 2026-12-10) · **Branch:** `feat/nav-02-configuracoes-em-subpaginas` · **Depende de:** nav 01, nav 05 · **Antes de:** chore 11, história 24 · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §1 · **Tela:** alterada (Configurações, menu lateral)

Como membro, quero que cada painel das Configurações seja uma página própria, aberta por um grupo expansível no menu lateral, para chegar direto ao que preciso sem rolar uma página enorme.

## Decisões do usuário (2026-12-10)

- **Antes da chore 11** (a ordem original era depois): com subpáginas, cada painel já fica curto; a chore 11 só passa a pôr o `?avisos=` na subpágina "Aviso do pipeline".
- **Título:** o `h1` de cada subpágina é o nome do painel ("Ambientes"), com o caminho `~/projetos/:slug/configuracoes/ambientes` acima; o card do painel perde o próprio `h2` e é nomeado pelo `h1`.
- **Foco ao abrir pelo menu:** no menu aberto o foco fica no subitem (como Board e Histórico hoje); no menu recolhido o painel flutuante fecha e o foco vai ao `h1` da subpágina. A spec dizia "sempre no `h1`" e foi corrigida.
- **Links que levariam para fora de uma edição** ficam só como texto ("Configurações > Serviços", "Configurações > Projeto"), para não perder o que não foi salvo: no `EditForm` (edição no drawer), na dica do `ServiceModal` e na dica "sem conexão de tarefas" das Regras. Fora da edição (vazio do board, `ServicesTable` no drawer, Leitura do código) viram links.
- **Sair das Regras com alteração não salva** pergunta "Descartar alterações?" (decisão do usuário na revisão, 2026-12-10): `useLeaveGuard` com o `useBlocker` do React Router. Durante o envio, "Descartar" fica desativado; salvo com o aviso aberto, a saída segue sozinha.
- É a história **nav 02**, não chore.

## Como está hoje

- `router.tsx`: `configuracoes` é uma rota só, com `SettingsPage` (`PageHeader` "Configurações" + seis painéis).
- `SideNav`: `SECTIONS` com Board, Histórico e Configurações como `NavLink`; recolhido, ícones com `title`. Nenhum item leva o foco ao `h1` (o foco fica no link).
- `Panel` (`components/ui`): `section` nomeada por um `h2` (com `headingRef` opcional para o foco de resgate). `ProjectPanel` desenha a própria `section` com `h2` "Projeto".
- `TeamMenu`: item "Configurações" (do projeto atual ou do padrão; desativado com "sem projeto", "carregando…" ou "indisponível").
- `BoardEmpty`: link "Criar ambiente" para `/configuracoes` com `focusTitleOnClick`. `EditForm` e `ServicesTable`: texto "Nenhum serviço cadastrado. Cadastre os serviços nas Configurações." `ServiceModal`: dica "…em Configurações > Projeto…".
- `ProjectPanel` (arquivar) navega para o board de outro projeto; renomear não muda o slug.
- Subcaminho desconhecido (`/p/atlas/configuracoes/xyz`) cairia no `*` geral, que manda para `/`.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** um painel por rota, aberto pelo grupo "Configurações" do menu lateral (aberto, recolhido e a 375px).

**Arquitetura:** uma lista única das subpáginas (`SETTINGS_PAGES`: slug, rótulo) alimenta as rotas, o menu e os links. `SettingsPage` vira o layout (`<Outlet />`) com o redirecionamento. Cada subpágina usa o `SettingsPanel` (`features/settings`), que desenha o `PageHeader` (caminho + `h1` com o `headingRef`) e um `Panel labelledBy` (a `section` nomeada pelo `h1`, sem `h2`); na implementação, o modo página saiu do `Panel` para ele não depender da casca. No menu aberto, "Configurações" vira botão de grupo; no recolhido, um `DropdownMenu` do Radix (o mesmo do menu do avatar) com os subitens.

**Tecnologias:** React 19, React Router 7, Radix (`radix-ui`), Tailwind v4, Vitest + Testing Library, Playwright.

### Restrições globais

- Subpáginas, nesta ordem e com estes rótulos: Projeto (`projeto`), Ambientes (`ambientes`), Serviços (`servicos`), Regras (`regras`), Aviso do pipeline (`aviso-do-pipeline`), Leitura do código (`leituras`; a história 24 troca o rótulo).
- `/p/:projeto/configuracoes` e qualquer subcaminho desconhecido redirecionam com `replace` para `/p/:projeto/configuracoes/projeto`.
- Grupo no menu aberto: `button` "Configurações" com `aria-expanded` e `aria-controls`, ícone `Settings` e um `ChevronDown` (`aria-hidden`) que gira aberto; só abre e fecha, não navega. Abre sozinho quando o endereço entra em Configurações (sem fechar o que a pessoa abriu); não guarda estado entre visitas. Subitens como `NavLink` com recuo e `aria-current="page"`. O botão do grupo leva o destaque de seção atual (cor `accent`) quando um subitem está aberto, mesmo fechado.
- Menu recolhido: o ícone de Configurações é o gatilho do `DropdownMenu` (`aria-label="Configurações"`, `title`), destacado dentro de Configurações; o painel abre ao lado (`side="right"`), com os seis subitens como itens-link e o atual marcado (`aria-current="page"`). Esc e clique fora devolvem o foco ao ícone; escolher um subitem leva o foco ao `h1` (escolher o atual deixa o foco voltar ao ícone).
- Nenhuma mudança na API, no banco ou no que cada painel faz. Só tokens; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.

### Foco da revisão

1. **Menu recolhido:** escolher um subitem leva o foco ao `h1` da subpágina e o Radix não o devolve ao ícone; Esc devolve ao ícone. Teste na tarefa 3.
2. **Foco de resgate** (`useRescueFocus`, `PanelStates`) continua indo ao título: agora o `h1`. Os testes atuais de Ambientes e Serviços cobrem; conferir que passam sem mudar a expectativa além do nível do título.
3. **`/configuracoes` antigo** (favoritos, o redirecionamento depois de arquivar) leva a `/projeto` sem entrada a mais no histórico.
4. **Um só `h1` por subpágina** e a `section` do painel nomeada por ele.
5. **375px:** o grupo abre em linha no menu empilhado, sem rolagem horizontal; nome de projeto longo não empurra o grupo.

---

### Tarefa 1: Design e documentação

**Arquivos:**
- Criar: `docs/adr/0008-configuracoes-em-subpaginas.md`.
- Criar: `docs/design/screens/App-Config-Subpagina.html` (menu aberto com o grupo aberto e a subpágina Ambientes; desktop e 375px; estados de foco no botão do grupo e no subitem) e `docs/design/screens/App-Casca-Config-Recolhida.html` (menu recolhido com o painel flutuante aberto).
- Modificar: `App-Config.html` (vira a subpágina Projeto com o menu do grupo) e as `App-Casca-*` que mostram o item Configurações (o item vira botão de grupo fechado).
- Modificar: `docs/design/docs/SCREENS.md` (Configurações do projeto, menu lateral, menu da equipe sem "Configurações", tabela de títulos e caminhos, a linha de foco do "Criar ambiente", os avisos "Nenhum serviço cadastrado") e `docs/design/docs/COMPONENTS.md` (`Panel` com `page`; grupo do menu). Anotar em `SCREENS.md` que as telas `App-Config-*` de estados continuam valendo para o **conteúdo** do painel; a casca delas é a da página única antiga.

- [x] **Passo 1:** ler `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`, `tokens.css`, `App-Config.html`, `App-Casca-Menu-Aberto.html`, `App-Casca-Recolhida.html` e `App-Menu-Equipe.html` (o painel flutuante segue o desenho dele).
- [x] **Passo 2:** escrever o ADR 0008 (contexto, decisão, consequências: rotas filhas, redirecionamento, `h1` por subpágina, foco).
- [x] **Passo 3:** desenhar as telas, só com tokens existentes.
- [x] **Passo 4:** atualizar `SCREENS.md` e `COMPONENTS.md`.
- [x] **Passo 5:** `pnpm lint` sem erro (inclui a varredura dos HTMLs).
- [x] **Passo 6:** commit `docs(design): Configurações em subpáginas e grupo no menu lateral`.

### Tarefa 2: Rotas, layout e `Panel` em modo página

**Arquivos:**
- Criar: `apps/web/src/features/settings/settingsPages.ts` (`SETTINGS_PAGES` e `settingsPath(slug, page?)`).
- Modificar: `apps/web/src/app/router.tsx`, `features/settings/SettingsPage.tsx` (layout + redirecionamento), `components/ui/Panel.tsx`, `app/layout/PageHeader.tsx` (`id` opcional no `h1`), `features/projects/ProjectPanel.tsx`, `features/settings/EnvironmentsPanel.tsx`, `ServicesPanel.tsx`, `RulesPanel.tsx`, `features/pipeline-notice/PipelineNoticePanel.tsx`, `CodeReadingPanel.tsx`.
- Teste: `features/projects/__tests__/ProjectScope.test.tsx`, `components/ui/__tests__/` (o `Panel`, se houver teste) e os testes dos painéis que abrem `/p/atlas/configuracoes` (`EnvironmentsPanel`, `Import`, `RulesPanel`, `RulesRelease`, `ServicesPanel`, `boardRefresh`, `CodeReadingPanel`, `PipelineNoticePanel`, `ProjectArchiveModal`, `ProjectConnectionsFields`, `ProjectRenameModal`).

**Interfaces:**
- Produz:
  ```ts
  export const SETTINGS_PAGES: readonly { slug: string; label: string }[];
  export function settingsPath(project: string, page?: string): string; // sem page: '/p/x/configuracoes/projeto'
  ```
- `Panel` ganha `page?: { path: string }`: com ele, `PageHeader` (`path`, `title`, `headingRef`, `id`) e depois a `section aria-labelledby={id do h1}`, sem `h2`.

- [x] **Passo 1: testes que falham:**
  - `ProjectScope.test`: o `it.each` de títulos troca a linha de Configurações por uma por subpágina (`/p/atlas/configuracoes/ambientes` → `h1` "Ambientes", caminho `~/projetos/atlas/configuracoes/ambientes`); novos: `/p/atlas/configuracoes` vai para `/projeto` com `replace` (a entrada anterior do histórico continua sendo a de antes); `/p/atlas/configuracoes/xyz` vai para `/projeto`; projeto inexistente em `/p/draco/configuracoes/regras` mostra "Projeto não encontrado".
  - Cada subpágina tem **um** `h1` e nenhum `h2` com o mesmo nome; a `region` do painel tem o nome do `h1`.
  - Os testes dos painéis passam a abrir a própria subpágina; onde procuram `heading` de nível 2 pelo nome do painel, passam a nível 1.
- [x] **Passo 2:** rodar `pnpm --filter @env/web exec vitest run src/features` e ver falhar.
- [x] **Passo 3:** implementar. As rotas filhas vêm de `SETTINGS_PAGES` (um elemento por slug), com `index` e `*` como `<Navigate replace to="projeto" />`.
- [x] **Passo 4:** rodar o pacote web inteiro (`vitest run`) e ver passar.
- [x] **Passo 5:** commit `feat(web): Configurações em subpáginas, uma por painel`.

### Tarefa 3: Grupo "Configurações" no menu lateral

**Arquivos:**
- Modificar: `apps/web/src/app/layout/SideNav.tsx` (talvez extrair `SettingsGroup.tsx` ao lado, se o arquivo crescer demais).
- Teste: `apps/web/src/app/layout/__tests__/SideNav.test.tsx`.

**Interfaces:**
- Consome: `SETTINGS_PAGES`, `settingsPath` (tarefa 2); `focusTitleOn` (`lib/titleFocus`).

- [x] **Passo 1: testes que falham:**
  - `no board, o grupo Configurações começa fechado`: `button "Configurações"` com `aria-expanded="false"`, sem os subitens.
  - `abrir o grupo mostra as seis subpáginas, na ordem`: clique e Enter/Espaço; links `['Projeto', 'Ambientes', 'Serviços', 'Regras', 'Aviso do pipeline', 'Leitura do código']`; clicar de novo fecha.
  - `dentro de Configurações o grupo abre sozinho e marca a subpágina`: em `/p/atlas/configuracoes/regras`, `aria-expanded="true"`, `link "Regras"` com `aria-current="page"`; o botão pode ser fechado.
  - `escolher um subitem no menu aberto mantém o foco nele` e muda o caminho.
  - `ir do board para Configurações por outro caminho abre o grupo` (navegar pelo roteador).
  - Recolhido: `o ícone Configurações abre o painel com os subitens` (`menuitem`s com os seis nomes); `escolher um leva ao h1 da subpágina` (foco no `h1` depois de `waitFor`); `Esc devolve o foco ao ícone`; `dentro de Configurações o ícone fica marcado`.
  - Tela estreita: o grupo abre em linha (mesmo comportamento do aberto).
  - Manter os testes de Board e Histórico, esqueleto, falha e largura.
- [x] **Passo 2:** rodar `vitest run src/app/layout/__tests__/SideNav.test.tsx` e ver falhar.
- [x] **Passo 3:** implementar. Antes, conferir na documentação do Radix instalado o `DropdownMenu.Content` (`side`, `onCloseAutoFocus`) e o `Item asChild` com link.
- [x] **Passo 4:** rodar o teste e os da casca (`AppShell`, `ProjectSelect`) e ver passar.
- [x] **Passo 5:** commit `feat(web): grupo Configurações no menu lateral`.

### Tarefa 4: Links para a subpágina certa e dropdown do avatar

**Arquivos:**
- Modificar: `features/board/BoardStates.tsx` (`Criar ambiente` → `settingsPath(slug, 'ambientes')`), `features/environment/ServicesTable.tsx` (link "Configurações > Serviços"), `features/environment/EditForm.tsx` (texto "Configurações > Serviços", sem link), `features/settings/ServiceModal.tsx` (o texto já diz "Configurações > Projeto"; sem link), `app/layout/TeamMenu.tsx` (sai o item "Configurações" e o que só servia a ele).
- Teste: `features/board/__tests__/BoardPage.test.tsx`, os testes do drawer que cobrem "Nenhum serviço cadastrado", `app/layout/__tests__/TeamMenu.test.tsx`.

- [x] **Passo 1: testes que falham:**
  - `BoardPage`: o link "Criar ambiente" aponta para `/p/atlas/configuracoes/ambientes` e leva o foco ao `h1` "Ambientes".
  - Drawer (visualização) sem serviços: `link "Configurações > Serviços"` para `/p/atlas/configuracoes/servicos`. Edição sem serviços: o texto "Configurações > Serviços" e **nenhum** link.
  - `TeamMenu`: não existe item "Configurações" (com e sem projeto); os testes que abriam Configurações pelo menu saem.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** `vitest run` do pacote web.
- [x] **Passo 5:** commit `feat(web): links levam à subpágina certa e Configurações sai do menu do avatar`.

### Tarefa 5: Ponta a ponta

**Arquivos:** `e2e/settings.spec.ts`, `projects.spec.ts`, `connections.spec.ts`, `import.spec.ts`, `pipeline-notice.spec.ts`, `deploy-apply.spec.ts`, `ticket-from-deploy.spec.ts`, `shell.spec.ts`.

- [x] **Passo 1:** trocar os `goto('/p/atlas/configuracoes')` pela subpágina do painel usado; ajustar o que procura o `h2` do painel; em `projects.spec.ts`, a expectativa `/p/draco/configuracoes` passa a `/p/draco/configuracoes/projeto`.
- [x] **Passo 2:** caso novo em `shell.spec.ts`: `Configurações pelo menu, aberto, recolhido e a 375px, só com teclado`: abrir o grupo, ir a Regras (foco fica no subitem), recolher, abrir o painel pelo ícone, escolher Serviços (foco no `h1`), e a 375px abrir o grupo em linha; e `/configuracoes` leva a `/configuracoes/projeto`.
- [x] **Passo 3:** `pnpm gates` com os specs acima verde.
- [x] **Passo 4:** commit `test(e2e): Configurações em subpáginas`.

### Tarefa 6: Conferência, revisão e entrega

- [x] **Passo 1:** usar o app no navegador (Playwright), desktop e 375px, só com teclado, tentando quebrar: link direto para cada subpágina, `/configuracoes/xyz`, recarregar numa subpágina, clique duplo no botão do grupo, nome de projeto longo, arquivar o projeto pela subpágina Projeto, foco de resgate ao arquivar um ambiente. Screenshots em `test-results/homologacao/`.
- [x] **Passo 2:** `pnpm gates --all` (mudou a casca e um primitivo de UI).
- [x] **Passo 3:** chamar o `revisor` com esta história e o diff; dar destino a cada sugestão (a pendência da nav 05 sobre o `useShellBar` só volta se o grupo mexer nele).
- [x] **Passo 4:** marcar `**Estado:** concluída` aqui e no README; push, PR `feat(nav): Configurações em subpáginas`, CI verde, comentário de pareceres, merge com squash.

## Fora desta história

- `?avisos=` (chore 11) e `?leitura=` com o rótulo "Leituras das conexões" (história 24): vêm depois, já sobre as subpáginas.
- Grupo Equipe e Visão geral (nav 03); avatar do usuário (nav 04).

## Ao concluir

- **Revisão:** 1ª rodada REPROVADO (três itens importantes), 2ª APROVADO. Corrigido no PR:
  - textos "no painel Projeto/Serviços";
  - o aviso ao sair das Regras (decisão do usuário);
  - `COMPONENTS.md` com o `SettingsPanel`;
  - classe própria do subitem;
  - Ctrl+clique no menu recolhido;
  - aviso durante o envio;
  - testes e esperas.
- **Desvio do plano:** o "modo página" saiu do `Panel` e virou o `SettingsPanel`; o `Panel` aceita `title` ou `labelledBy`. O `DiscardDialog` foi para `components/ui`.
- **Limite conhecido:** recarregar ou fechar a aba com as Regras alteradas não pergunta (só a navegação dentro do app). Descartado: o mesmo vale para o resto do app, e o aviso do navegador não deixa escolher o texto.
