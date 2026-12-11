# Navegação 03 — Grupo Equipe no rodapé do menu

**Estado:** concluída (plano aprovado em 2026-12-10) · **Branch:** `feat/nav-03-grupo-equipe` · **Depende de:** nav 01 (altura fixa do menu; o rodapé ancorado na base), nav 05 (menu só com o projeto aberto), nav 02 (padrão de grupo expansível) · **Antes de:** nav 04 · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §2 · **Tela:** nova (Visão geral) e alterada (menu lateral)

Como membro, quero encontrar a equipe, os membros e as conexões num lugar só do menu lateral, separado do que é do projeto e do que é meu.

## Escopo

- O bloco da equipe sai do topo do menu lateral. No rodapé, antes de "Recolher", um **botão largo e preenchido** (token de superfície, sem contorno) com o **nome inteiro** da equipe e uma seta (`aria-expanded`). O nome longo corta com reticências e tem `title`.
- Abre **para cima**, com **Visão geral** (`/equipe`), **Membros** e **Conexões** (endereços de hoje, sem mudar). O miolo do menu rola por dentro, então abrir o grupo nunca tira "Recolher" da tela.
- Menu recolhido: o quadrado com a sigla abre um painel flutuante para cima, com os mesmos itens. Tela estreita: abre em linha, para baixo.
- **Visão geral** (`/equipe`): página nova, só leitura (conteúdo abaixo, nas decisões).
- `AppShell`: `/equipe` entra na lista de páginas da equipe (sem depender da lista de projetos).
- Membros e Conexões **continuam no dropdown** até a história 04.

## Decisões do usuário (2026-12-10)

- **Visão geral com o nome da equipe no título:** o `h1` é o nome da equipe ("Acme"), não "Visão geral". Abaixo, o endereço e dois painéis-atalho com resumo: **Membros** (pessoas, admins, convites pendentes, link "Ver membros") e **Conexões** (uma linha por conexão: nome, tipo, estado com ponto e texto; link "Ver conexões").
- **Endereço só com o slug** (`acme`, em mono), como no menu do avatar e no painel Projeto. A spec dizia `env.app/slug`; corrigida aqui (o app ainda não tem domínio público).
- **Menu sem projeto aberto** (Visão geral, Membros, Conexões, projeto não encontrado): o grupo Equipe **abre sozinho** nas páginas da equipe, e o alto do menu mostra uma dica discreta: "Nenhum projeto aberto. Escolha um no seletor."
- **Equipe sem nenhum projeto** (decisão na revisão, 2026-12-11): a dica vira "Nenhum projeto ainda. Crie um no seletor.", porque o seletor só oferece "Novo projeto".

## Como está hoje

- `SideNav` aberto: bloco estático da equipe no alto (sigla + nome, `title`), miolo `data-scroll-region` com o projeto, "Recolher", alça. Recolhido: `span role="img"` "Equipe Acme" no alto, `Rule`, seções, "Expandir".
- `SettingsGroup`/`SettingsFlyout` (nav 02): o padrão do grupo (botão com `aria-expanded`/`aria-controls`, abre sozinho ao entrar, não guarda estado) e do painel flutuante (Radix `DropdownMenu`, foco no `h1` ao escolher).
- `AppShell`: `standalone` = `/equipe/membros` ou `/equipe/conexoes` (aparecem sem a lista de projetos).
- API: `/me` traz `team { id, name, slug }`; `/members` traz `members` (com `role`) e `invites`; `/connections` traz a lista com `kind` e `state`. Os hooks `useMembers` e `useConnections` já existem. **Nenhum endpoint novo.**
- O avatar da nav se chama "Equipe Acme" (até a nav 04). Por isso o grupo do menu fica dentro de uma `nav "Equipe"` e o botão se chama só pelo nome da equipe, para não haver dois "Equipe Acme".

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** grupo Equipe no rodapé do menu (aberto, recolhido e a 375px) e a página Visão geral.

**Arquitetura:** uma lista `TEAM_PAGES` (rótulo e caminho) alimenta o grupo e o painel flutuante. `TeamGroup.tsx` (ao lado do `SettingsGroup`) tem o `TeamGroup` (menu aberto e estreito) e o `TeamFlyout` (recolhido). A página `TeamOverviewPage` fica em `features/team/`, reaproveitando `useMembers` e `useConnections`.

**Tecnologias:** React 19, React Router 7, Radix (`radix-ui`), Tailwind v4, Vitest + Testing Library, Playwright.

### Restrições globais

- Itens, nesta ordem: Visão geral (`/equipe`), Membros (`/equipe/membros`), Conexões (`/equipe/conexoes`).
- **Grupo, menu aberto (larga):** `nav aria-label="Equipe"` no rodapé, antes de "Recolher". Botão de 44px de altura mínima, largura total, `bg-surface` sem borda, texto 14/600 `fg` com o nome inteiro (reticências, `title`), `ChevronUp` (`aria-hidden`) à direita que gira aberto. `aria-expanded`, `aria-controls`; nome acessível = o nome da equipe. A lista fica **acima** do botão (antes dele no DOM, para a ordem do Tab seguir a da tela). Ao abrir pelo botão, o foco vai ao primeiro item; Esc dentro da lista fecha e devolve o foco ao botão. Clicar no botão de novo fecha.
- **Tela estreita:** a lista fica **depois** do botão (abre para baixo, empurra "Recolher"); abrir não move o foco; Esc também fecha e devolve o foco ao botão.
- **Abre sozinho** ao entrar numa página da equipe (`/equipe` e filhas), sem fechar o que a pessoa abriu; não guarda estado. Nas páginas da equipe o botão fica em `accent`, mesmo fechado. Item atual com `aria-current="page"`; escolher um item no menu aberto deixa o foco nele.
- **Menu recolhido:** o quadrado com a sigla sai do alto e vai para a base, antes de "Expandir" (com o `Rule` acima dele). É o gatilho do `DropdownMenu` (`aria-label` = nome da equipe, `title`), dentro de uma `nav "Equipe"`, marcado nas páginas da equipe. O painel abre à direita, **alinhado pela base** (`side="right"`, `align="end"`: cresce para cima), com o rótulo (nome da equipe) e os três itens. Esc e clique fora devolvem o foco ao quadrado; escolher um item leva o foco ao `h1`.
- **Dica sem projeto:** no menu aberto, sem projeto atual e sem a lista carregando, o miolo mostra "Nenhum projeto aberto. Escolha um no seletor." (13px, `fg-muted`). Com a lista em falha, não mostra (a página já explica).
- **Visão geral** (`/equipe`): `PageHeader` com `~/equipe` e `h1` = nome da equipe. Abaixo do cabeçalho, "Endereço" e o slug em mono. Painel "Membros": "N pessoas · N admins" e "N convites pendentes" (ou "Nenhum convite pendente"), link "Ver membros". Painel "Conexões": uma linha por conexão (nome, `tipo · plataforma`, estado com ponto e texto, como na página Conexões), ou "Nenhuma conexão ainda."; link "Ver conexões". Cada painel tem o próprio carregando (esqueleto com `role="status"`) e a própria falha (texto e "Tentar de novo"); os links funcionam em todos os estados. Mesmo conteúdo para admin e membro.
- Nenhuma mudança na API ou no banco. Só tokens; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.

### Foco da revisão

1. **Grupo que abre para cima:** abrir leva o foco ao primeiro item; Tab segue Visão geral → Membros → Conexões → botão → Recolher; Esc devolve o foco ao botão. Teste na tarefa 3.
2. **Rodapé sempre à vista:** com o grupo aberto e o grupo Configurações aberto, "Recolher" e o botão da equipe continuam na tela; o miolo rola. Conferência no navegador (tarefa 5).
3. **Nomes acessíveis sem colisão:** só um "Equipe Acme" na página (o avatar), em qualquer estado do menu.
4. **Visão geral independente da lista de projetos:** aparece com a lista carregando ou em falha (como Membros).
5. **375px:** grupo em linha, para baixo; nome de equipe longo não empurra a seta.

---

### Tarefa 1: Design e documentação

**Arquivos:**
- Criar: `docs/design/screens/App-Equipe-Visao-Geral.html` (desktop e 375px; com o grupo aberto no menu e a dica no alto; estados de carregando e falha de um painel, vazio de conexões, foco no botão do grupo) e `App-Casca-Equipe-Recolhida.html` (recolhido com o painel flutuante aberto).
- Modificar: as `App-Casca-*` (o bloco do alto sai; o botão da equipe vai ao rodapé, fechado; no recolhido, o quadrado vai à base).
- Modificar: `docs/design/docs/SCREENS.md` (casca: bloco da equipe → grupo Equipe; rotas e artboards; páginas; "Visão geral da equipe"), `COMPONENTS.md` (grupo Equipe), spec da navegação (§2, endereço só com o slug e `h1` com o nome da equipe), `docs/design/index.html` se listar as telas.

- [x] **Passo 1:** ler `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`, `tokens.css`, `App-Casca-Menu-Aberto.html`, `App-Casca-Config-Recolhida.html`, `App-Conexoes.html`.
- [x] **Passo 2:** desenhar as telas, só com tokens existentes.
- [x] **Passo 3:** atualizar `SCREENS.md`, `COMPONENTS.md` e a spec.
- [x] **Passo 4:** `pnpm lint` sem erro (inclui a varredura dos HTMLs).
- [x] **Passo 5:** commit `docs(design): grupo Equipe no rodapé do menu e Visão geral`.

### Tarefa 2: Rota e página Visão geral

**Arquivos:**
- Criar: `apps/web/src/features/team/teamPages.ts` (`TEAM_PAGES`), `features/team/TeamOverviewPage.tsx`.
- Modificar: `app/router.tsx` (`/equipe`), `app/layout/AppShell.tsx` (`standalone` = qualquer página da equipe).
- Teste: `features/team/__tests__/TeamOverviewPage.test.tsx`, `app/layout/__tests__/AppShell.test.tsx`.

**Interfaces:**
```ts
export const TEAM_PAGES: readonly { path: string; label: string }[]; // Visão geral, Membros, Conexões
```

- [x] **Passo 1: testes que falham:**
  - `/equipe` mostra `h1` "Acme", caminho `~/equipe` e o endereço `acme` em mono.
  - Painel Membros com "3 pessoas · 1 admin" e "1 convite pendente" (fixture); link "Ver membros" para `/equipe/membros`. Sem convites: "Nenhum convite pendente". Singular e plural ("1 pessoa").
  - Painel Conexões lista nome, tipo e estado de cada conexão; vazio: "Nenhuma conexão ainda."; link "Ver conexões".
  - Carregando: cada painel com `role="status"`; falha de um painel: texto e "Tentar de novo", e o outro painel continua; tentar de novo com sucesso mostra o resumo.
  - `AppShell`: `/equipe` aparece com a lista de projetos carregando e em falha (sem o `h1` oculto da falha).
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** ver passar.
- [x] **Passo 5:** commit `feat(web): página Visão geral da equipe`.

### Tarefa 3: Grupo Equipe no rodapé do menu

**Arquivos:**
- Criar: `apps/web/src/app/layout/TeamGroup.tsx` (`TeamGroup`, `TeamFlyout`).
- Modificar: `app/layout/SideNav.tsx` (sai o bloco do alto; rodapé; dica sem projeto), `sideNavClasses.ts` se precisar.
- Teste: `app/layout/__tests__/SideNav.test.tsx` (substitui os testes do bloco estático e da sigla `img`).

- [x] **Passo 1: testes que falham:**
  - No board: `navigation "Equipe"` com `button "Acme"` (`title="Acme"`, `aria-expanded="false"`), depois de `navigation "Seções do projeto"` e antes de "Recolher" na ordem do documento; não existe mais o bloco do alto.
  - Abrir: `aria-expanded="true"`, links `['Visão geral', 'Membros', 'Conexões']`, foco no primeiro; a lista vem antes do botão no DOM; Esc fecha e devolve o foco ao botão; clicar de novo fecha.
  - Em `/equipe/membros`: o grupo já está aberto, "Membros" com `aria-current="page"`, botão em `accent`; o foco não se move sozinho; a dica "Nenhum projeto aberto…" aparece. No board, sem dica.
  - Escolher um item no menu aberto navega e deixa o foco no link.
  - Estreita: a lista vem depois do botão; abrir não move o foco.
  - Recolhido: o quadrado "Acme" (botão, `title`) fica depois das seções; abre o painel com os três itens (`menuitem`); escolher leva ao `h1`; Esc devolve o foco ao quadrado; marcado nas páginas da equipe.
  - Só um elemento com nome "Equipe Acme" na página, aberto e recolhido.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar (antes, conferir no Radix instalado o `align="end"` do `DropdownMenu.Content`); **Passo 4:** rodar o teste e os da casca (`AppShell`, `ProjectSelect`, `TeamMenu`) e ver passar.
- [x] **Passo 5:** commit `feat(web): grupo Equipe no rodapé do menu lateral`.

### Tarefa 4: Ponta a ponta

**Arquivos:** `e2e/shell.spec.ts` (caso novo), e os specs que procuram o bloco da equipe, se houver.

- [x] **Passo 1:** caso `grupo Equipe e Visão geral, aberto, recolhido e a 375px, só com teclado`: no board, Tab até o botão da equipe, abrir (foco em Visão geral), Enter → `/equipe` com o `h1` "Acme"; Tab até "Ver membros" e Enter → Membros; recolher, abrir o painel pelo quadrado, escolher Conexões (foco no `h1`); a 375px, abrir o grupo em linha. Checagem de acessibilidade (`expectAccessibleScreen`) na Visão geral.
- [x] **Passo 2:** `pnpm gates e2e/shell.spec.ts e2e/members.spec.ts e2e/connections.spec.ts` verde.
- [x] **Passo 3:** commit `test(e2e): grupo Equipe e Visão geral`.

### Tarefa 5: Conferência, revisão e entrega

- [x] **Passo 1:** usar o app no navegador (Playwright), desktop e 375px, só com teclado, tentando quebrar: link direto para `/equipe`, recarregar, nome de equipe longo, os dois grupos abertos numa janela baixa, clique duplo no botão da equipe, equipe sem conexões. Screenshots em `test-results/homologacao/`.
- [x] **Passo 2:** `pnpm gates --all` (mudou a casca).
- [x] **Passo 3:** chamar o `revisor` com esta história e o diff; dar destino a cada sugestão.
- [x] **Passo 4:** marcar `**Estado:** concluída` aqui e no README; push, PR `feat(nav): grupo Equipe no rodapé do menu e Visão geral`, CI verde, comentário de pareceres, merge com squash.

## Fora desta história

- Tirar Membros e Conexões do dropdown e o avatar do usuário (nav 04).
- Renomear a equipe ou editar a Visão geral (spec: não objetivo).

## Ao concluir

- **Revisão:** 1ª rodada APROVADO com um item importante que pedia decisão do usuário (a dica com a equipe sem projeto) e sete sugestões; 2ª rodada APROVADO. Corrigido no PR:
  - dica "Nenhum projeto ainda. Crie um no seletor." com a equipe sem projeto (decisão do usuário, 2026-12-11);
  - nome da equipe no quadrado recolhido sem herdar o `uppercase` (`normal-case`);
  - um canto só no quadrado da equipe (`TEAM_SQUARE_CLASS`);
  - texto do carregando como prop, sem `toLowerCase`;
  - testes: falha da lista, Tab até o "Recolher", sigla, alerta pelo texto;
  - ressalva das telas antigas em `SCREENS.md`.
- **Na conferência:** o axe apontou `label-content-name-mismatch` no quadrado recolhido (sigla visível diferente do `aria-label`): o quadrado passou a ser nomeado pelo conteúdo (`namedByContent` no `SideNavFlyout`). A seta do grupo aponta para onde a lista abre (para baixo na tela estreita).
- **Desvio do plano:** o painel flutuante virou o componente comum `SideNavFlyout` e a regra "abre sozinho" o hook `useGroupOpen`, usados também por Configurações. O ponto de estado da conexão virou `ConnectionState`, usado pela página Conexões e pela Visão geral.
- **Teste lento:** o teste de acessibilidade de `e2e/settings.spec.ts` passava dos 30 s com a casca maior; ganhou `test.slow()`, como o equivalente de `projects.spec.ts`.
