# Navegação: Configurações em subpáginas, avatar do usuário e grupo Equipe — design

**Estado:** aprovada em 2026-12-10 · **Data:** 2026-12-10 · **Origem:** pedido do usuário em 2026-12-10 · **Spec afetada:** fase 1, "Configurações do projeto" e "Menu da equipe"; fase 2, §5.4 (painéis de aviso e leitura) · **Complementada por:** [menu do projeto](2026-12-10-menu-do-projeto-design.md) (2026-12-10)

**Atualização (2026-12-29, [chore 22](../../backlog/chore/22-pagina-deploys.md)):** a página "Aviso do pipeline" passou a se chamar **Deploys** (`/configuracoes/deploys`), em três cards. Onde este documento cita o nome ou o endereço antigo da página, vale o novo.

## Intenção

A tela de Configurações reúne seis painéis numa página só (Projeto, Ambientes, Serviços, Regras, Aviso do pipeline, Leitura do código) e já está comprida; as histórias seguintes só a alongam. Além disso, o dropdown do avatar mistura três coisas que não têm o mesmo dono: Membros e Conexões (da **equipe**), Configurações (do **projeto**) e as contas (do **usuário**). O avatar mostra a sigla da equipe, e o nome da pessoa só aparece lá dentro.

O objetivo é que cada coisa fique no lugar do seu dono:

- as Configurações moram no menu lateral, dentro do projeto, e cada painel é uma página com endereço próprio;
- o avatar e o dropdown da nav são **do usuário** (quem sou, de qual equipe, trocar de conta, sair);
- a equipe tem um grupo próprio no rodapé do menu lateral.

Com a paginação dos deploys (chore 11), cada tela fica curta e com link direto.

## Objetivos

1. "Configurações" no menu lateral vira um **grupo expansível** com um subitem por painel; cada subitem abre uma página com rota própria.
2. O avatar da nav mostra a pessoa, não a equipe. O dropdown mostra nome, e-mail, de qual equipe ela é, as contas, "Adicionar conta" e "Sair". Sai dele: Membros, Conexões e Configurações.
3. O bloco da equipe sai do topo do menu lateral e passa a ser o **rodapé**: um grupo expansível "Equipe" com **Visão geral** (página nova), **Membros** e **Conexões**.
4. Ficar claro, só de olhar, o que é do usuário e o que é da equipe.
5. Registrar em `docs/backlog/pendencias.md` a futura tela de configurações do usuário.
6. **Casca independente do conteúdo.** O menu lateral fica preso na altura da janela (o "Recolher" e o rodapé da equipe sempre à vista, qualquer que seja o tamanho da página), e a nav do topo esconde ao rolar para baixo e volta ao rolar para cima. Nenhum dos dois cobre o conteúdo.
7. **Menu lateral redimensionável.** A pessoa arrasta a borda do menu para alargar ou estreitar, e o conteúdo principal se ajusta à largura que sobra, na hora. A largura fica guardada.

## Não objetivos

- Nenhuma configuração nova, nenhuma mudança no que cada painel faz, nenhuma mudança na API nem no banco.
- Não há tela de configurações do usuário agora (só o registro).
- Não é possível renomear a equipe nem editar a visão geral (a página nova é só leitura).
- O estado aberto ou fechado dos grupos não é guardado entre visitas.

## Anti-objetivos (seria falha mesmo que "funcione")

- Perder o acesso direto às Configurações: o link do board vazio, os avisos dos modais e `/configuracoes` continuam levando ao lugar certo.
- Membros e Conexões ficarem sem entrada no menu em algum ponto da entrega (ver "Ordem das fatias").
- Regredir teclado, foco ou leitor de tela: o menu recolhido, o grupo expansível e a troca de subpágina têm de ser operáveis só com teclado.
- Alterar a identidade visual: só tokens e componentes existentes.

## Restrições

- `CLAUDE.md` do projeto: planejar antes, TDD, tokens (nenhum hex solto), alvos ≥ 44px, `aria-hidden` ou `aria-label` nos ícones, interface em pt-BR, dados fictícios, testes em `__tests__/`.
- **A spec vence o design quando divergirem, e divergência com a spec é decisão do usuário.** Esta mudança altera a spec (Configurações deixa de ser uma página com painéis): vai num ADR e em atualização de `SCREENS.md`, aprovados aqui.
- O menu recolhido (só ícones) e a tela estreita (menu empilhado acima do conteúdo, abaixo de `md`) já existem e precisam ser atendidos.
- A chore 11 (`?avisos=` na URL) e a história 24 (`?leitura=`) já têm plano aprovado e mexem nestes painéis.

## Abordagens consideradas

| | Como | Troca |
|---|---|---|
| **A (escolhida)** | Cada painel vira uma rota filha de `/p/:projeto/configuracoes/…`; o menu ganha um grupo expansível; no menu recolhido o ícone abre um painel flutuante com os subitens. | Resolve o tamanho da página e dá link direto por painel. Custa rotas, testes, e2e, textos e spec. |
| B | Uma página só, com subitens que rolam até o card (âncoras). | Mudança menor, mas a página continua comprida; o ganho de navegação não vem. |
| C | Abas dentro da página, sem mexer no menu. | Não é o dropdown pedido; sem subitem na barra lateral. |

O usuário escolheu **A**, em **três PRs** (2026-12-10), e escolheu o rodapé da equipe como **grupo expansível** (e não um link único para uma página com abas).

## Design

### 1. Configurações em subpáginas

Rotas (filhas de `/p/:projeto/configuracoes`, dentro da casca e do `ProjectScope`):

| Subitem | Rota | Painel de hoje |
|---|---|---|
| Projeto | `/projeto` | `ProjectPanel` |
| Ambientes | `/ambientes` | `EnvironmentsPanel` |
| Serviços | `/servicos` | `ServicesPanel` |
| Regras | `/regras` | `RulesPanel` |
| Aviso do pipeline | `/aviso-do-pipeline` | `PipelineNoticePanel` |
| Leitura do código | `/leituras` | `CodeReadingPanel` (a história 24 troca o rótulo para "Leituras das conexões") |

- `/p/:projeto/configuracoes` **redireciona** (replace) para `/projeto`. Os endereços antigos continuam válidos.
- Cada subpágina tem um `PageHeader` (`~/projetos/:slug/configuracoes/<painel>`) e **um `h1`**, que é o nome do painel ("Ambientes"); o card perde o próprio `h2` e é nomeado pelo `h1` (decisão do usuário, 2026-12-10). **Foco** (corrigido em 2026-12-10: as seções do menu não levam o foco ao `h1`, ele fica no link): no menu aberto o foco fica no subitem escolhido; no menu recolhido o painel flutuante fecha e o foco vai ao `h1` da subpágina.
- Menu lateral: "Configurações" deixa de ser um link e vira um botão de grupo (`aria-expanded`) com a lista de subitens embaixo (mesma indentação dos itens do projeto). O grupo abre sozinho quando o endereço está dentro de Configurações e pode ser fechado à mão. O subitem aberto leva `aria-current="page"`.
- Menu recolhido: o ícone de Configurações abre um painel flutuante (Radix, como o menu do avatar) com os subitens como links; Esc e clique fora fecham e o foco volta ao ícone.
- Abaixo de `md`: o grupo abre em linha no menu empilhado; conferir a 375px.
- Links que citam Configurações passam a apontar para o subitem certo: o vazio do board (`BoardStates`, para `/ambientes`) e o aviso "Nenhum serviço cadastrado" do drawer (`ServicesTable`, link "Configurações > Serviços"). Onde um link tiraria a pessoa de uma edição sem salvar, fica só o texto com o caminho (decisão do usuário, 2026-12-10): no `EditForm` ("Configurações > Serviços"), na dica do `ServiceModal` e na dica "sem conexão de tarefas" das Regras ("Configurações > Projeto"). Fora da edição, a Leitura do código também leva por link a "Configurações > Projeto" e "Configurações > Serviços".
- Sair das Regras com alteração não salva (pelo menu ou outro link do app) pergunta "Descartar alterações?", o mesmo aviso do drawer (decisão do usuário, 2026-12-10, na revisão). Durante o envio, "Descartar" fica desativado; salvo com o aviso aberto, a saída segue sozinha. Recarregar ou fechar a aba não pergunta.
- `?avisos=` (chore 11) fica na subpágina Aviso do pipeline, e `?leitura=` (história 24) na de Leituras.

### 2. Rodapé da equipe e página Visão geral

- O bloco da equipe sai do **topo** do menu lateral. No rodapé, antes de "Recolher", entra um grupo "Equipe" com **Visão geral** (`/equipe`), **Membros** (`/equipe/membros`) e **Conexões** (`/equipe/conexoes`). Os endereços de Membros e Conexões **não mudam**.
- **O botão** é um retângulo de largura total, com **fundo preenchido** (token de superfície, sem contorno), o **nome inteiro da equipe** (corta com reticências e tem `title`) e uma seta (`aria-expanded`). Sem avatar quadrado: o quadrado com a sigla só existe no menu recolhido, onde não cabe o nome.
- **Como abre:** como o botão está ancorado na base do menu, a lista de itens **abre para cima**, acima do botão. O miolo do menu (o projeto aberto e suas seções; desde a [spec do menu do projeto](2026-12-10-menu-do-projeto-design.md), os projetos não são mais listados no menu) ocupa o espaço que sobra e **rola por dentro** (`min-h-0` e `overflow-y-auto`), então abrir o grupo nunca empurra "Recolher" nem o próprio botão para fora da tela.
- Menu recolhido: o quadrado da equipe abre um painel flutuante (também para cima) com os mesmos três itens. Tela estreita: o grupo abre em linha, para baixo, no menu empilhado.
- **Visão geral** (`/equipe`): página nova, só leitura, com o nome da equipe **como `h1`**, o endereço (**só o slug**, em mono; corrigido em 2026-12-10 por decisão do usuário: o app ainda não tem domínio público, e era `env.app/slug`) e painéis-atalho com um resumo para Membros (pessoas, admins, convites pendentes) e Conexões (uma linha por conexão, com o estado), usando só dados que a API já devolve. Detalhes em `SCREENS.md` ("Visão geral da equipe") e na [história nav 03](../../backlog/navegacao/03-grupo-equipe.md).
- Fora de um projeto (Visão geral, Membros, Conexões), o grupo abre sozinho e o alto do menu mostra a dica "Nenhum projeto aberto. Escolha um no seletor." (decisão do usuário, 2026-12-10); com a equipe sem nenhum projeto, "Nenhum projeto ainda. Crie um no seletor." (decisão do usuário na revisão, 2026-12-11).
- Como a equipe é conhecida mesmo sem projeto, o grupo aparece sempre; já o de Configurações só aparece dentro de um projeto (como hoje).

### 3. Casca fixa e menu redimensionável

Hoje a casca rola junto com o conteúdo: numa página longa o menu lateral cresce até o fim e o "Recolher" fica lá embaixo. Estas mudanças de comportamento valem para **todas** as telas de membro.

**Como se prende, sem cobrir o conteúdo.** Nem a nav nem o menu usam `position: fixed`, que tiraria os dois do fluxo e deixaria o conteúdo por baixo deles. Os dois continuam **no layout** e usam `position: sticky`: a nav no topo (`top-0`) e o menu lateral logo abaixo dela, com a altura da janela menos o que a nav ocupa (`self-start`, `h-[calc(100dvh-var(--nav-offset))]`, `top: var(--nav-offset)`). O conteúdo principal é o irmão flexível ao lado do menu e ocupa sempre **o que sobra**.

- **Menu lateral preso** (de `md` para cima). Ele ocupa a altura visível da janela e **não rola com a página**. O que não couber (muitos projetos, grupos abertos) rola **dentro** do menu; o rodapé (grupo Equipe e "Recolher") fica sempre visível. O conteúdo principal rola sozinho ao lado.
- **Menu redimensionável** (de `md` para cima, menu aberto). A borda direita do menu é uma alça que a pessoa **arrasta** para alargar ou estreitar. A largura vira uma variável de CSS (`--sidebar-width`); como o conteúdo é o irmão flexível, ele muda de largura junto, sem ficar por baixo do menu e sem salto.
  - Limites: mínimo no valor de hoje (244px, token `--spacing-sidebar`) e máximo de **360px** (proposta, a pedido do usuário de que não seja muito largo; o valor final se confirma na etapa de design; o conteúdo nunca fica menor que o mínimo do `max-w-content` em telas médias).
  - **Teclado e leitor de tela:** a alça é um `role="separator"` focável, `aria-orientation="vertical"`, com `aria-valuenow`, `aria-valuemin`, `aria-valuemax` e nome acessível ("Largura do menu lateral"); setas esquerda e direita mudam a largura (passo de 16px; Shift, 64px), `Home` volta ao mínimo, `End` vai ao máximo, e **duplo clique** restaura o padrão. Sem isso só o mouse alcançaria a função.
  - **Gesto:** eventos de ponteiro com captura (`setPointerCapture`), para o arraste continuar fora da alça e funcionar em toque; durante o arraste, seleção de texto desligada e cursor `col-resize`; sem a transição de largura enquanto arrasta.
  - **Guardado:** a largura entra no mesmo `localStorage` do menu (`env.sidebar`, com o armazenamento seguro de hoje), e só vale um número dentro dos limites; valor editado ou fora do intervalo volta ao padrão. A escolha aberto ou recolhido continua à parte: recolher não apaga a largura, e expandir volta a ela.
  - **Alvo:** a regra de alvos ≥ 44px do projeto não cabe numa alça que fica na borda entre duas áreas. **Decidido pelo usuário (2026-12-10), exceção à regra dos 44px só para a alça:** a área de clique tem cerca de 12px (visual de 1px, mais forte no hover e no foco), e a função tem equivalente completo por teclado, que é o que a regra protege.
  - Menu recolhido: sem alça (largura fixa de 68px). Tela estreita: sem alça (menu empilhado em largura total).
- **Nav do topo que some e volta.** Ao rolar para baixo, a nav sai da tela; ao rolar para cima, volta; no topo da página fica sempre visível. Enquanto a nav está escondida, o menu lateral usa a altura toda da janela, e volta a descontar a nav quando ela reaparece (a posição e a altura do menu seguem o estado da nav, com transição curta).
- **Regras de acessibilidade:** a nav volta (e não esconde) enquanto houver foco dentro dela, e ao dar Tab para ela vinda de baixo; com `prefers-reduced-motion`, sem transição e a nav **não esconde** (fica fixa). O conteúdo ganha `scroll-padding-top` para a nav fixa não cobrir o elemento que recebe foco, e o foco de "resgate" para o `h1` (`useRescueFocus`) continua funcionando.
- **Tela estreita (abaixo de `md`):** o menu continua empilhado acima do conteúdo e rola com a página (decisão minha: ali ele não divide a tela com o conteúdo, e o "Recolher" fica a um toque do topo); a nav esconde e volta do mesmo jeito, com o mesmo `sticky`.
- **A nav escondida não deixa vazio:** a nav é `sticky`, então só ocupa lugar no layout no topo da página. Ao rolar, o que a esconde é um deslocamento visual (`translateY`), e o conteúdo, que já passou por baixo do espaço dela, não salta. O menu lateral, que também é `sticky`, é quem sobe e desce com `--nav-offset`.
- Ficam por conta da etapa de design a medida da transição e o limite de rolagem que dispara o esconder (para um tremor do dedo ou do mouse não fazer a nav piscar).

### 4. Avatar e dropdown do usuário

- O avatar da nav passa a mostrar as **iniciais da pessoa** (`sigla(user.name)`), redondo, para não se confundir com o quadrado da equipe no menu lateral. O nome acessível do botão é o nome da pessoa.
- Dropdown: cabeçalho com avatar, **nome e e-mail** do usuário e uma linha "Equipe <nome>" (informação, não link); as contas salvas, "Adicionar conta", "Sair" e "Sair de todas" (`AccountMenuItems`, sem mudança de comportamento). Os limites e a regra de troca de conta ficam como estão.
- O componente `TeamMenu` é renomeado para algo como `UserMenu`; o termo "Equipe" deixa de nomear o botão.

## Ordem das fatias (quatro PRs, em sequência)

Ajustes em relação ao que foi conversado: (a) entrou uma fatia nova, a **casca fixa**, que vem primeiro: ela resolve a dor mais imediata e o rodapé da equipe só faz sentido num menu de altura fixa; (b) a **ordem das fatias do avatar e do rodapé foi trocada**: se o avatar fosse refeito antes do rodapé da equipe, Membros e Conexões ficariam sem nenhuma entrada no menu entre um PR e outro.

1. **Casca fixa e menu redimensionável** (menu e nav presos com `sticky`, nav que some e volta, alça de arrastar): só comportamento e CSS, sem rota nova. Ajusta `AppShell`, `TopNav`, `SideNav`, `useSidebar` (a largura), a tela `App-Casca*` e a spec. Se ficar grande no plano, o redimensionamento vira uma fatia própria logo depois.
2. **Configurações em subpáginas** (chore ou história, a decidir no plano): ADR, rotas, grupo no menu (aberto e recolhido), links, spec e telas. Tira "Configurações" do dropdown atual, que passa a ser redundante.
3. **Grupo Equipe no rodapé**, com a Visão geral. Membros e Conexões continuam no dropdown até o PR 4, para ninguém ficar sem acesso.
4. **Avatar e dropdown do usuário**: tira Membros e Conexões do dropdown, troca o avatar e o cabeçalho.

Quanto às outras histórias já planejadas: fazer a **chore 11** depois da fatia 2 (decisão do usuário, 2026-12-10; antes era antes), e a **história 24** depois da fatia 1 (o plano da 24 precisa atualizar o caminho e o nome do painel). Fica registrado na hora de planejar a fatia 1.

## O que cada fatia toca (levantado em 2026-12-10)

- **Código:** `router.tsx`, `SideNav.tsx`, `TeamMenu.tsx` (→ `UserMenu`), `TopNav.tsx`, `AppShell.tsx` (a casca fixa e a lista de páginas "da equipe" ganha `/equipe`), `SettingsPage.tsx` (vira layout de redirecionamento), `BoardStates.tsx`, `EditForm.tsx`, `ServicesTable.tsx`, `ServiceModal.tsx`.
- **Testes de unidade:** `SideNav`, `TeamMenu`, `AppShell`, `ProjectSelect`, `AccountNotice`, `accessAndSignOut`, `reloadDuringSignOut`, `ProjectScope`, `BoardPage` e os testes dos painéis que montam `SettingsPage`.
- **E2E:** `settings`, `projects`, `connections`, `import`, `pipeline-notice`, `deploy-apply`, `ticket-from-deploy`, `members`.
- **Docs:** ADR `0008`, `SCREENS.md` (Configurações, menu da equipe, menu lateral), `COMPONENTS.md`, e as telas `App-Config*`, `App-Casca*`, `App-Menu-Equipe*` em `docs/design/screens/`. Os HTMLs de design mostram a casca inteira e são muitos: o plano de cada fatia lista o que adaptar.
- **Pendências:** nova linha "Configurações do usuário" em `pendencias.md`.

## Decisões minhas (o usuário pode corrigir)

- Slugs das subpáginas e a ordem do menu (Projeto, Ambientes, Serviços, Regras, Aviso do pipeline, Leitura do código): a ordem atual da página.
- O grupo abre sozinho dentro de Configurações e não guarda o estado.
- Avatar do usuário redondo e o da equipe quadrado, para diferenciar.
- Grupo "Equipe" sempre visível; "Configurações" só dentro de um projeto.
- O botão da equipe abre para cima; o miolo do menu rola por dentro.
- `sticky` em vez de `fixed`, para o conteúdo nunca ficar por baixo da casca.
- Largura do menu: de 244px a 360px, guardada no `localStorage`; sem alça no menu recolhido nem na tela estreita.
- No menu empilhado da tela estreita, o menu não é fixo (só a nav esconde e volta).
- Com `prefers-reduced-motion`, a nav não esconde.
- Visão geral somente leitura, sem renomear a equipe.

## Fica para quem constrói

- A medida da transição e o limite de rolagem da nav que some e volta, e como o menu lateral acompanha a altura dela.
- A aparência da alça (hover, foco, arraste).
- O desenho exato (HTML) de cada tela e do painel flutuante do menu recolhido, a 375px e em desktop, com os estados vazio, carregando, erro, desativado e foco.
- O conteúdo da Visão geral, dentro do que a API já devolve.
- Se a fatia 1 é chore ou história, e a numeração.
- Como evitar título repetido entre o `h1` da subpágina e o `h2` do painel.

## Critérios de sucesso

- O menu lateral pode ser alargado e estreitado arrastando a borda (e pelo teclado); o conteúdo se ajusta à largura que sobra, nunca fica por baixo do menu nem da nav, e a largura é lembrada.
- Numa página longa, o "Recolher" e o rodapé da equipe estão sempre à vista; a nav some ao rolar para baixo e volta ao rolar para cima, sem cobrir o foco e sem esconder enquanto há foco nela.
- Cada painel de Configurações tem endereço próprio, abre pelo menu lateral (aberto, recolhido e a 375px) e funciona só com teclado.
- `/configuracoes` continua funcionando.
- O avatar da nav é da pessoa e o dropdown diz de qual equipe ela é; nada de Membros, Conexões ou Configurações nele.
- Membros e Conexões têm entrada em todo o tempo e, no fim, no rodapé do menu.
- A spec, o ADR e as telas de design estão atualizados; portões verdes e parecer do revisor em cada PR.
