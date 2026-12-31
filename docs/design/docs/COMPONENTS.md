# Componentes

Convenção: cada componente em `src/components/ui/` (primitivos) ou `src/components/env/` (de domínio). Tamanhos em px; classes Tailwind sugeridas entre crases. Estados obrigatórios: padrão, hover, foco (`:focus-visible`), desativado, e erro quando for campo.

## Ícones (lucide-react)
branch → `GitBranch` · check → `Check` · aviso → `TriangleAlert` · busca → `Search` · chevron → `ChevronDown` · fechar → `X` · recolher/expandir → `ChevronLeft`/`ChevronRight` · lock → `Lock` · sincronizar → `RefreshCw` · board → `LayoutDashboard` · histórico → `History` · configurações → `Settings` · menu lateral → `PanelLeft` · arquivar → `Archive` · incluir → `Plus` · subir/descer → `ArrowUp`/`ArrowDown` · apagar → `Trash2` · remover pessoa → `UserMinus` · aviso informativo → `Info` · cancelar convite → `X` · conta em uso → `Check` · adicionar conta → `Plus` · sair → `LogOut` · sair de todas as contas → `Power`. Tamanho 14–18, `stroke-width` 1.8, `aria-hidden`.

## Button
Tamanhos: `md` (48px) e `sm` (44px), ambos com `px-[18px]`; `row` (44px, `px-3.5`), para as ações de linha de cadastro caberem lado a lado em 375px. Variantes (`rounded-sm`, `font-sans font-semibold text-sm`, borda 1px):
| variante | borda/texto | fundo | hover |
|---|---|---|---|
| `accent` (primária) | `accent` | transparente | `bg-accent/12` |
| `blue` (reservar) | `reservado` | `reservado/8` | fundo `reservado`, texto `bg` |
| `red` (usar) | `uso` | `uso/8` | fundo `uso`, texto `bg` |
| `green` (liberar, desbloquear) | `livre` | `livre/8` | fundo `livre`, texto `bg` |
| `orange` (bloquear) | `bloqueado` | `bloqueado/8` | fundo `bloqueado`, texto `bg` |
| `ghost` (cancelar, secundário) | `line-strong`, texto `fg-soft` | transparente | `surface-hover-2` |
A ação que muda o status do ambiente usa a cor do status de destino (reservar azul, usar vermelho, liberar verde, bloquear laranja); desbloquear fica verde, porque o ambiente volta ao status que tinha. Nos modais dessas ações, a confirmação de reservar e a de liberar usam a primária (`accent`); a de bloquear usa `orange`. Ações principais levam o glifo `>` em mono antes do rótulo (`> Reservar`); `Bloquear` leva o ícone `Lock`. Ícone-botão: 44×44, `rounded-md`, borda `line-strong`; também aceita `aria-disabled="true"`, com a aparência de desativado e sem hover (setas de ordenar). Em rodapé de modal os botões ficam em linha com `flex-1`, quebrando linha se faltar espaço. Botão secundário dentro de tabela: altura 44.

Ícone à esquerda (prop `icon`, um ícone do `lucide-react`): 16, traço 1.8, `aria-hidden`, fora do nome do botão; `spinning` gira o ícone (`animate-spin motion-reduce:animate-none`) enquanto a ação anda. Usado por "Atualizar agora" das Leituras das conexões (`RefreshCw`), no lugar do glifo `>`.

Em envio: `disabled`, rótulo mantido (o nome acessível não muda) e, abaixo, uma linha de situação `role="status"` em `text-[13.5px] text-fg-muted` ("Criando a equipe…"). A região existe antes de ter texto, para o leitor de tela anunciar a troca; vazia, não deve ocupar espaço visível. O texto garante que a situação não dependa só do botão esmaecido. Exceção: quando o botão fica na tela, com o foco, enquanto o pedido corre ("Criar equipe", "Convidar", "Tentar de novo", "Continuar com Google", "Salvar alterações", "Descartar" e as setas de ordenar), ele usa `aria-disabled="true"` no lugar de `disabled` (que tira o foco), com a mesma aparência, e quem o usa ignora novos acionamentos.

## AuthLayout e Logo (`app/layout/`)
- `Logo`: `.env_` em `font-mono font-bold text-[21px]`; o `_` em `text-accent cursor-blink` e `aria-hidden`.
- `AuthLayout`: coluna com `min-h-dvh`, `.scanline` e `.accent-line`; `<header class="px-4 py-4 sm:px-6 sm:py-5">` com o `Logo`; `<main>` centralizado, `flex-1 items-center gap-5 px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16`.
- Cartão (login e criar equipe): `w-full rounded-lg border border-line bg-surface-2 p-5 sm:p-7 gap-5`, `max-w-[460px]` no login e `max-w-[560px]` em criar equipe. `h1` 28/600 e texto 15 `fg-soft`.
- Painel (sem permissão e esqueleto de sessão): o do `EmptyState`, com `max-w-content`.

## AppShell, TopNav e PageHeader (`app/layout/`)
- `AppShell`: coluna `min-h-dvh` com `.scanline`, `TopNav` (com a `.accent-line` dentro, `absolute inset-x-0 top-0`) e, abaixo, `flex flex-1 flex-col md:flex-row` com `SideNav` e `<main class="min-w-0 flex-1 px-4 pt-5 pb-12 md:px-6">`; dentro, caixa `w-full max-w-content mx-auto flex flex-col gap-5`.
- `TopNav`: `<header>` com `sticky top-0 z-20 bg-bg flex flex-wrap items-center gap-3 min-h-16 border-b border-line-subtle px-4 py-2.5 md:px-6`; some com `data-hidden="true"` (`-translate-y-full`, 200ms, sem transição com movimento reduzido), pelo hook `useShellBar`, que publica `--nav-height` e `--nav-offset` em `<html>`. Grupo (gap 6) com o botão do menu (`IconButton` com `PanelLeft` 20, "Alternar menu lateral", `title="Menu lateral"`, `aria-expanded`) e o `Logo` em link `h-11`; seletor; menu do usuário com `ml-auto`. Abaixo de `md`, o seletor tem `basis-[calc(100%-56px)]`.
- `PageHeader`: caminho `font-mono text-xs text-fg-muted wrap-anywhere` e `h1` `text-[28px] font-semibold tracking-[-0.02em] wrap-anywhere`, gap 6. O `h1` aceita foco programático (`tabIndex={-1}`); o mesmo vale para o `h1` do `EmptyState`.
- `EmptyState` na casca: `p-5` abaixo de `md`.

## Sigla (equipe e projeto)
Duas letras (uma palavra: as duas primeiras; várias: iniciais da primeira e da última), maiúsculas só pela classe `uppercase`. Quando a sigla está num botão ou link, ela é `aria-hidden` e o nome completo vai em texto `sr-only` no mesmo elemento (com `aria-label` sobre a sigla o axe acusa nome diferente do texto visível). Siglas repetidas se distinguem pelo `title` e pelo nome acessível.

## ProjectSelect
O `Select` com rótulo escondido "Projeto", gatilho `h-11` mono 13/600, `min-w-[220px] max-w-[440px]` (todo o espaço da linha abaixo de `md`) e prefixo `~/projetos/` (`font-normal text-fg-muted`, `aria-hidden`). Slug longo corta no gatilho e quebra na lista (`break-all`, itens com altura mínima 44). Sem escolha: "escolher"; desativado: "carregando…" ou "indisponível", em `fg-muted`. Equipe sem projeto: "nenhum", ativo, só com a ação.
- **Ação "Novo projeto"** (navegação 05; `App-Casca-Seletor-Aberto`, `-Longo`): última linha da lista, depois de um separador (`h-px bg-line`). Usa a prop `action` do `Select` (`{ label, icon, onSelect }`): um item como os outros (44px, foco e destaque iguais), em Inter 14/500 `fg-muted`, com o ícone `Plus` 16 (`aria-hidden`). Não vira valor: escolher abre o `ProjectCreateModal` sem trocar o projeto, e o modal devolve o foco ao gatilho.

## Modais de projeto e painel
- Usam `Modal`, `Field`, `Banner` e `Button`. Rodapé: principal `flex-auto`, "Cancelar" ghost e a linha `role="status"` com `w-full text-[13.5px] text-fg-muted empty:-mt-2`. O botão de envio fica fora do `<form>` e aponta para ele com `form="..."`.
- Caixa de aviso (último projeto): `data-status="bloqueado"`, `flex gap-2.5 rounded-md border border-(--status)/32 bg-(--status)/10 p-3`, `TriangleAlert` na cor e texto `text-[13.5px] text-fg`.
- Painel "Projeto": `rounded-lg border border-line bg-surface-2 p-5 gap-4 w-full max-w-[1000px]`, `h2` 16/600, `dl` com linhas `min-h-[52px] border-t border-line-subtle`, `grid-cols-[120px_1fr]` (uma coluna abaixo de `md`).

## Membros e convites (`features/members/`)
Só primitivos existentes (`Field`, `Select`, `Button`, `Modal`, `Banner`, `Tag`, `Avatar`, `Skeleton`) e tokens atuais. Textos e foco em SCREENS.md.

- Painel: `<section aria-labelledby>` com a caixa do painel "Projeto" (`rounded-lg border border-line bg-surface-2 p-5 flex flex-col gap-4 w-full max-w-[1000px]`) e `h2` 16/600.
- Formulário de convite: `flex flex-col gap-4`; campos em `flex flex-wrap items-start gap-4`, E-mail `flex-[1_1_280px]`, Papel `flex-[0_1_200px]` (os dois `basis-full` abaixo de `md`). Botão `accent` com `prompt`, `md:self-start`. Texto do painel `text-sm text-fg-soft`.
- Aviso sem envio de e-mail: vai na prop `hint` do `Field`, como `<span class="flex items-start gap-1.5 text-fg">` com `Info` 14 `text-fg-muted`.
- Linha de situação do convite: `role="status"`, sempre presente, `text-[13.5px] empty:-mt-4 wrap-anywhere`; enviando em `text-fg-muted`; sucesso em `flex items-start gap-2 text-fg` com `Check` 16 `text-livre` (o texto diz o resultado; a cor só reforça).
- Lista: `<ul aria-labelledby>` (id do `h2`), não é tabela, para não rolar na horizontal. Linha `<li class="flex flex-wrap items-center gap-x-4 gap-y-2 min-h-[52px] border-t border-line-subtle py-3 last:pb-0">`.
  - Identidade: `flex flex-1 basis-[260px] min-w-0 items-center gap-3` (`basis-full` abaixo de `md`); `Avatar` 32 (só em membros); nome ou e-mail do convite `text-sm font-semibold wrap-anywhere`; segunda linha `text-[13px] text-fg-muted wrap-anywhere`. "(você)" em `font-normal text-fg-muted`.
  - Papel: `Tag` numa caixa `md:w-[72px] shrink-0`.
  - Ações (só admin): `flex flex-wrap gap-2 w-full md:w-[290px] md:justify-end`; botões `size="sm"` (44px), `flex-auto md:flex-none`. "Tornar admin"/"Tornar membro" `ghost`; "Remover" `orange` com `UserMinus` 16; "Cancelar convite" `orange` com `X` 16.
- Nome acessível das ações (`aria-label`, começando pelo texto visível): "Tornar admin: :nome (:email)", "Tornar membro: :nome (:email)", "Remover :nome (:email)", "Cancelar convite de :email".
- Modais: corpo com pergunta `text-[15px] leading-relaxed text-fg-soft wrap-anywhere` (`strong` em `text-fg`), lista como a de arquivar projeto ou a caixa de aviso laranja, e `Banner` no fim.
- `ModalFooter` (o antigo rodapé dos modais de projeto): ganha a prop opcional `cancelLabel` (padrão "Cancelar"). Cancelar convite usa "Manter convite", para não ter dois botões "Cancelar…" lado a lado.
- Esqueleto: dois painéis; título 160×20 e 180×20; linhas com quadrado 32 (membros), barras 40–60% e 55–70%, tag 56×22.

## Configurações do projeto (`features/settings/`)
Pastas (arq 03): as três telas em `ui/` (`EnvironmentsPanel`, `ServicesPanel`, `RulesPanel`); os outros componentes em `components/`; `hooks/` e `utils/`.
Só primitivos e tokens existentes (`Button`, `IconButton`, `Field`, `Select`, `Switch`, `Tag`, `EnvName`, `Banner`, `RetryButton`, `Modal`, `ModalFooter`, `Skeleton`). Textos e foco em SCREENS.md.

- `Panel`, `ConfirmModal` (com `Question`, `Facts` e `Warning`) e `useModalClose` passam de `features/members/` para `components/ui/`, sem mudar a aparência. Os painéis daqui usam `Panel` com `headingRef`.
- **Subpágina das Configurações** (navegação 02): `SettingsPanel` (`features/settings/components`) recebe `page` (o slug de `SETTINGS_PAGES`) e desenha o `PageHeader` (caminho e `h1` com o `headingRef`) e, abaixo, `Panel labelledBy={id do h1}`: a `section` nomeada pelo `h1`, sem `h2`. O `Panel` em si não conhece a casca: aceita `title` (com `h2`) ou `labelledBy` (sem). As listas de cadastro passam a ter `aria-labelledby` do `h1`.
- **`SettingsLink`** (navegação 02): "Configurações > Serviços" como link no meio de um texto (`text-accent underline`, `inline-flex min-h-11`), com o foco no título da subpágina que chega. Só fora de edição; numa edição, o mesmo caminho fica só como texto.
- Linhas de cadastro: lista (`<ul>` em ambientes, `<ol>` em serviços) com `aria-labelledby` do `h2`, e não `<table>`, para empilhar sem rolagem horizontal. Linha `flex flex-wrap items-center gap-x-3 gap-y-2 min-h-14 border-t border-line-subtle py-3`; valores em `<dl>` (rótulo 12px `fg-muted` em 120px + valor mono 13px `fg-soft`, `wrap-anywhere`); ações `flex flex-wrap gap-2 w-full`, botões `size="row"` (44px, `px-3.5`) com `flex-auto`.
- Em colunas (consulta de contêiner no painel, `@container`): ambientes em `@2xl`, `grid-cols-[minmax(0,1.1fr)_120px_minmax(0,1.4fr)_224px]`; serviços em `@3xl`, `grid-cols-[48px_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)_320px]`. O `dl` entra na grade (`contents`), os `dt` ficam `sr-only` e uma linha de cabeçalho `aria-hidden`, 12px `fg-muted` e altura mín. 32, dá os títulos. Ações à direita.
- Nome do ambiente: `<EnvName size="inline">`. Nome do serviço: mono 600 13px, como digitado. Posição: mono 13px `fg-muted`, `aria-hidden` (a `<ol>` já informa).
- Botão de incluir: `Button variant="ghost"` com `w-full border-dashed` e `Plus` 16 (`AddButton`). No limite (prop `blocked`, em serviços e em ambientes): `aria-disabled="true"`, acionamentos ignorados e, abaixo, o motivo em `text-[13.5px] text-fg-muted`, ligado por `aria-describedby`.
- Vazio: `border-t border-line-subtle pt-4 text-sm text-fg-muted` (o `EmptyState` de página não é usado dentro de painel).
- Regras: três `Panel` com `h2` (`gap-5` entre eles), cada um com um formulário `flex flex-col gap-4`; `Select` numa caixa `max-w-[260px]`; botões em `flex flex-wrap gap-2` (Salvar `flex-auto md:flex-none`); linha de situação como a do convite (`Check` em `livre` no sucesso). O interruptor desativado usa `readOnly` do `Switch`, com o motivo em 12,5px `fg-muted` ligado por `describedBy`.
- Esqueletos: ambientes e serviços com três linhas (barra 96×14, tag 56×22, barra 40%, bloco 88×44); regras com duas barras de 48px de altura na largura toda e uma de 260px.

## EnvName (nome do ambiente)
Sempre minúsculo e mono, dentro de caixa escura (`bg-bg border rounded`), com prompt:
- `lg` (título do modal do ambiente): `$ lyra`, `font-mono font-bold text-[26px]`, padding `8 16`, `rounded-md`, borda na cor do status a 40%; `$` em `fg-muted`.
- `md` (card, título de modal): `> lyra`, `font-mono font-semibold text-base`, padding `5 10`, `rounded-sm`, borda `line-strong`; `>` em `accent`.
- `sm` (resumo dentro de modal): `font-mono font-semibold text-[13px]`, padding `3 8`.
- `inline` (dentro de frases, histórico, tabela de configurações): só `font-mono font-semibold`, sem caixa. No histórico leva um ponto de 7px na cor do status à esquerda.
Não usar no menu lateral, em textos longos nem para nomes de pessoas. Receber `name` na caixa original e aplicar `lowercase` por classe.

## Tag
`font-sans text-xs font-medium text-fg-muted border border-line-strong rounded-sm px-2 py-0.5`. Valores: Interno (validação e QA do próprio time), Externo (outros times e apresentações a clientes), Base (espelho de produção, na branch principal) para o ambiente; ver "Tipo do ambiente" na spec da fase 1, §6. Para a fonte da informação: Código, Tarefas, Pipeline, Manual (o tipo da fonte da informação; o nome da plataforma virá do registro de provedores).

## StatusText e tokens de status
- No card: linha "Status: **Livre**" com o valor em `text-[status] font-semibold`; reservado mostra também `· há 3 h` em `fg-muted`.
- Cabeçalho de coluna: `font-mono font-bold text-[13px] text-[status] lowercase` com colchetes `[livres]` e contagem à direita (`font-mono font-semibold`), borda inferior `status/50`.
- Token da linha de status (`2 livre`): botão `h-11 px-3 rounded-sm border border-transparent font-mono text-[13px] font-medium lowercase text-(--status)` com ponto de 6px na cor; `aria-pressed`; hover `status/8`. Ativo: fundo `status/16`, borda `status/60` e `Check` 14 no lugar do ponto.

## Avatar de pessoa
Quadrado `rounded-sm`, fundo `avatar`, borda `status/45`, iniciais `font-bold`. Tamanhos 30–32 (card e modal do ambiente), 44. Decorativo (`aria-hidden`); o nome fica ao lado.

## EnvCard (ver `.env-card` em tokens.css)
Estrutura, nesta ordem: cabeçalho (`EnvName md` + `Tag`), lista de campos `dl` (rótulo `fg-muted text-[13px]` 84px + valor `text-sm`), aviso opcional, ação ou pessoas.
Campos: **Status**, **Ticket** (título em mono 700 + `·` + chave em mono `fg-soft`; escolha do usuário na história 11), **Branch** (ícone + mono, truncar com reticências), **Deploy** (relativo), **Serviços** (`ConsistencyLabel`). Quando cada um aparece: SCREENS.md > "Board e modal do ambiente (fase 1)".
Depois dos campos:
- divergência (qualquer status): frase `text-[13px] text-bloqueado wrap-anywhere` ("O serviço batch está em main e não combina com feat/PAY-88-pix."), serviços e branches em mono.
- ticket das branches (`TicketNotice`, fase 2, história 19; qualquer status): frase no mesmo estilo da divergência, chaves em mono. "Serviço em outro ticket: PAY-91." ou "Serviços em tickets diferentes: PAY-88 e PAY-91." (até duas chaves, depois "mais n").
- bloqueado: caixa `rounded-sm border border-bloqueado/32 bg-bloqueado/10 px-3 py-2.5 text-[13px]` com "!" em laranja e a **descrição**.
- pessoas (Dev, QA; qualquer status): lista com borda superior tracejada `status/45`, `Avatar` 32 com o status, papel 12px `fg-muted` sobre o nome 14px.
- ações (prop `actions`, vazia até as histórias de ação): no fim, em `card-action` (no design, no livre, botão `blue` de largura total `> Reservar ambiente`).

Padding 16, gap 14. Cabeçalho com `flex-wrap`: nome longo ocupa a linha e a `Tag` desce. `dl` em `grid-cols-[84px_minmax(0,1fr)] gap-2`. **O card inteiro abre o modal do ambiente**: o nome (`h3`) é um `<a>` com a classe `card-link` (área esticada) e `min-h-11`, com o anel de foco padrão no próprio link; botões dentro levam `card-action`. Hover e foco-dentro mostram contorno claro. Rota: `/p/:projeto/ambientes/:ambiente`, mantendo `?destaque`.

## ConsistencyLabel
`inline-flex items-start gap-1.5 text-[13px]`: `Check` 15 e texto em `livre`, ou `TriangleAlert` 15 e texto em `bloqueado`; nomes de serviço em mono. Usado no card e no título da seção "Serviços" (textos em SCREENS.md).

## StatusLine
`flex flex-wrap items-center justify-between gap-x-5 gap-y-2`. À esquerda, o comando (mono 13 `fg-muted`, `$` em acento) e o grupo de tokens (`flex flex-wrap gap-x-2 gap-y-1`). À direita (`ml-auto flex items-center gap-3`), a linha `role="status"` (13.5 `fg-muted`) e o `IconButton` de atualizar; ocupado, `aria-disabled` e `animate-spin` no ícone.

## EnvColumn
`<section>` com `env-column relative`, `min-w-[260px]`, `flex-1 basis-[260px]`, `min-h-[600px]`, padding 12, gap 12. Cabeçalho (`h2` e contagem; para leitor de tela, "2 ambientes"), cards e no fim o botão "Novo" (`Plus` 16, altura 48, borda tracejada `status/32`, texto `fg-muted`; no hover, borda e texto na cor). Linha de colunas: `flex min-w-0 gap-4 overflow-x-auto pb-2`. O `relative` na coluna é necessário: sem ele, os textos `sr-only` saem da caixa de rolagem e a página rola na horizontal.

"Novo" no limite de ambientes (textos e foco em SCREENS.md > "Limite de ambientes no board"):
- A coluna recebe o id da frase (por exemplo `newBlockedBy`); com ele, o botão leva `aria-disabled="true"` e `aria-describedby`, e ignora acionamentos.
- Aparência: mesma altura (48) e texto `fg-muted`; borda tracejada `line`; `cursor-not-allowed`; sem hover; foco padrão. Depois de "Novo", "· limite de 50" em `text-[12.5px] font-normal` (número vindo da constante do limite). **Sem opacidade**, como nos itens desativados do menu do usuário: a dica precisa manter o contraste, e a mudança é dita em texto, não só em cor.
- Frase (no board, não na coluna): `<p role="status" class="flex items-start gap-2 text-[13.5px] text-fg-muted empty:-mt-5">`, com `Info` 14 `aria-hidden` (`mt-[3px] shrink-0`) e o texto; abaixo do limite fica sem filhos. O `-mt-5` anula o `gap-5` da página.

Destaque (token pressionado), transição de 200ms:
- escolhida: `border-solid border-(--status) shadow-[inset_0_0_0_1px_var(--status)]`, cabeçalho com borda inferior de 2px na cor;
- demais: `opacity-88 border-line-subtle`. O 88% é o limite de contraste; não reduzir.

## Modal largo (`components/ui/LargeModal`)
`Dialog` no meio da janela (na horizontal e na vertical), `max-w-[1080px]` (token `--container-modal-lg`), altura fixa `min(780px, 100dvh - 5rem)`, fundo `surface`, borda `line-strong`, `rounded-lg`, sombra `0 24px 64px rgb(0 0 0/.6)`, scrim `.72`. Abaixo de `md`, tela cheia. Fica em `z-20`: os modais de ação (`z-30`) abrem por cima. A altura não acompanha o conteúdo: abrir um campo ou aparecer um aviso não move o topo nem o X.
- Movimento (DESIGN.md, "Movimento"): sobe ao entrar e desce ao sair. A saída só anima quando quem usa desmonta o modal dentro de um `AnimatePresence`; enquanto sai, nada nele responde.
- Topo (fixo): o que o dono mandar à esquerda, ações e o X "Fechar" (44), que recebe o foco na abertura. Gradiente `status/8`.
- Corpo (rola): focável (`tabIndex={0}`, `role="group"`, "Detalhes do ambiente", anel de foco para dentro). As colunas são de quem usa.
- Rodapé (fixo): fundo `bg`, borda superior `line`, padding `16 20`. Pode ficar montado só para o leitor de tela (`footerHidden`), para a região viva existir antes do texto.

## Modal do ambiente (`features/environment/ui/EnvModal`)
Telas `App-Ambiente*`. Textos, estados e foco em SCREENS.md > "Board e modal do ambiente (fase 1)".
- **Topo:** caminho em texto (`slug` do projeto em mono `›` Board `›` `EnvName inline`), 13.5px `fg-muted`; `CopyLinkButton` ("Copiar link do ambiente", `Link` 18, com "Link copiado" em `role="status"`) e o X. Abaixo de `md`, o aviso vai para uma linha própria no topo, sem espremer o caminho (a tela aprovada o mostra ao lado; vale este texto).
- **Duas colunas a partir de `lg`** (principal e lateral de 380px, fundo `surface-2`, borda esquerda `line`). Abaixo, uma só, nesta ordem: nome, status, ações, avisos, "Ligado a", "Serviços" e "Detalhes".
- **Nome:** `EnvName lg` e a `Tag` do tipo.
- **Status** (`StatusBadge`, no alto da lateral): caixa de 44px, `rounded-sm`, borda `status/60`, fundo `status/16`, ponto de 8px e o texto na cor. No modal é o gatilho do menu de uso (`interactive`: vira `button`, com `ChevronDown` 16 e `status/26` no hover); sem isso só mostra.
- **Ações** (`EnvActions`), no alto da coluna principal; abaixo de `md`, um botão por linha:

| status | ações |
|---|---|
| livre | Reservar (blue), Usar (red), Bloquear (orange) |
| reservado | Usar (red, só quem pode), Liberar (green, só quem pode), Bloquear |
| em uso | Liberar (green), Bloquear |
| bloqueado | Desbloquear (green) |

- **Avisos**, abaixo das ações: `rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-3 text-[13.5px]`, ícone laranja 18 (`Lock` no bloqueio, `TriangleAlert` na divergência e no ticket das branches) e título 14px 600 laranja.
- **Aviso de deploy em ambiente reservado** (`ReservedDeployNote`, sobre o `Note` dos avisos): é o primeiro dos avisos, com `TriangleAlert`, o texto e, para quem pode responder, `> Está em uso` (`Button variant="red"`) e `Foi engano` (`ghost`), lado a lado (um por linha abaixo de `md`). Enviando: `aria-disabled`, sem clique duplo. Falha em `role="alert"`, abaixo dos botões. No card, o mesmo texto numa caixa como a do bloqueio, com `TriangleAlert` 16 `aria-hidden`, sem botão.
- **Seções** (`EnvSection`): título `text-sm font-semibold text-[status]` + linha de 1px `status/35` + conteúdo; à direita do título pode haver um resumo (ex.: `✓ 4/4 alinhados`).
  - **Ligado a** (`LinkedSection`): `dl` em `grid-cols-[140px_minmax(0,1fr)] gap-x-2 gap-y-4` (abaixo de `md`, uma coluna, rótulo acima); valor 15px com a origem (`OriginTag`: `Tag` "Manual", "Código", "Tarefas" ou "Pipeline") ao lado.
  - **Serviços** (`ServicesTable`): `<table class="w-full table-fixed">` numa caixa `overflow-hidden rounded-md border border-line`; colunas 96 / resto / 104 / 110px (abaixo de `lg`, a última tem 40px; abaixo de `md`: 72 / resto / 76 / 34); cabeçalho 36px `bg-surface`, 12px `fg-muted`; linhas de no mínimo 52px; serviço mono 600 13px (`th scope="row"`); branch mono 13px `fg-soft`, inteira (`wrap-anywhere`), com a `OriginTag` embaixo; deploy 13px `fg-muted`; situação com ícone e, a partir de `lg`, "Alinhado", "Diverge" ou "Sem branch" (antes, o texto é só para o leitor de tela); linha divergente com fundo `bloqueado/7`.
- **Detalhes** (`DetailsPanel`, na lateral): caixa `rounded-md border border-line bg-surface`, título 14px 600 e um `dl` de linhas de no mínimo 52px, rótulo de 96px 13px `fg-muted`, valor 14px; pessoas com `Avatar` 32; a `OriginTag` à direita. Abaixo da caixa, a nota 12.5px `fg-muted`.

## Campos editáveis do ambiente (`features/environment/components/inline`)
Edição no lugar, um campo por vez (fase 2, história 30, ADR 0016). Textos, estados e foco em SCREENS.md > "Editar no modal do ambiente". Só primitivos e tokens existentes.

- **`InlineField`:** fechado, um `button` com `min-h-11 min-w-11 rounded-sm border-transparent`, hover `border-line-strong bg-surface-hover-2`; a margem negativa alinha o texto com o que não se edita. No toque e abaixo de `md`, sublinhado `decoration-dashed decoration-fg-muted`. O prefixo "Editar :campo: " é `sr-only`. Sem valor (`display` vazio), o botão mostra `emptyLabel` ("Adicionar Dev") em `fg-muted`, sem o prefixo; `emptyContext` completa o nome em `sr-only` ("de :serviço"). Aberto, uma coluna `gap-2`: o editor, "Salvando…" (12.5px `fg-muted`), o erro (`FieldError`, com "Tentar de novo" `accent size="row"` e "Descartar" `ghost`) ou a disputa (caixa `border-bloqueado/32 bg-bloqueado/10`, `TriangleAlert` 18, com "Salvar o meu" `orange` e "Manter o atual" `ghost`). A variante `compact` não aumenta a altura da linha da tabela.
- **Onde abre:** nos "Detalhes", a linha do campo passa a uma coluna; na tabela "Serviços", a célula ocupa as três últimas colunas (duas sem validação de consistência) e as vizinhas se escondem.
- **`UsageMenu`:** Radix `DropdownMenu` sobre o `StatusBadge`, itens `menuitemradio` de 44px com o ponto do status e `Check`; painel `w-72`, com o desenho do menu do usuário.
- **`InlineEdits`:** o que os campos dividem: envios em fila, o anúncio para o leitor de tela e o "salve o aberto antes de seguir" (`settle`), usado pelas ações e por fechar o modal. Fora dele, `settle` não faz nada.
- **Dev e QA (`PersonField`, fase 2, história 20):** combobox ARIA 1.2, o mesmo desenho do ticket: `role="combobox"` com `aria-controls`, `aria-expanded` e `aria-activedescendant`, e lista (`role="listbox"`, opções de 44px) com os nomes de `useMembers()` que contêm o texto digitado, sem diferenciar caixa. Abre ao focar, ao digitar e com a seta para baixo; setas movem, Enter escolhe, Esc fecha só a lista (`data-popup-open`), clique escolhe. Nome digitado por inteiro fecha a lista. Texto livre sempre vale e a caixa digitada é mantida. Região `role="status"` anuncia "N sugestões". `autocomplete="off"`, `spellcheck="false"`.
- **Data de deploy:** `<input type="datetime-local">` com `color-scheme: dark`, mono 14 e altura 48. O rótulo diz "Deploy de :serviço (horário local)". O valor mostrado é no fuso do navegador; o enviado é ISO UTC (`lib/tempo`).

## Aviso "Descartar alterações?" (`components/ui/DiscardDialog`)
Sem X; usado ao sair das Regras (navegação 02). `role="alertdialog"`, `max-w-[540px]`, título 20/600, uma frase e botões "Continuar editando" (`accent`, `> `, foco inicial) e "Descartar" (`orange`), `flex-auto`. Esc e scrim = "Continuar editando".

## Modal
Centralizado, `max-w-[540px]`, fundo `surface`, borda `line-strong`, `rounded-lg`, sombra `0 24px 64px rgb(0 0 0/.6)`. Cabeçalho (título 20px/600 + X 44), corpo padding 20 com gap 18, rodapé com borda superior. Título de ação com `EnvName md` ("Reservar `> vega`"). Primeira linha do corpo: `EnvName sm` + Tag + status + ticket.

## Field, Select e demais controles
- Campo: `<label>` 13px/600 `fg-soft` + controle 48px (`bg-surface-2 border border-line-strong rounded-sm px-3 text-sm`) + dica 12.5px `fg-muted`. `textarea` min 96px. Campos de dado (ticket, regex) em `font-mono`. Erro: borda `uso`, texto de erro abaixo com ícone; `aria-invalid` e `aria-describedby`.
- **Select (componente próprio, não o nativo).** Opção longa quebra linha e o check não encolhe. Gatilho igual ao campo, com chevron; aberto: borda e anel em `accent` (`ring-[3px] ring-accent/15`), chevron girado. Lista: `bg-surface border border-line-strong rounded-md shadow-[0_16px_40px_rgb(0_0_0/.55)] p-1.5`, itens de 44px `rounded-sm px-3`; hover `surface-hover-2`; selecionado `bg-accent/10 text-accent font-semibold` com `Check` à direita. Usar `Radix Select` (`role="listbox"`/`option`, teclado e typeahead). Mesma lógica para o seletor de projeto da nav (mono) e os filtros do histórico.
- Switch: trilho 44×26 `rounded-full`, ligado `livre/25` com bolinha `livre`; desligado `avatar` com bolinha `fg-muted`; rótulo à esquerda, linha 48.
- Radio em chips (prazo da reserva): `min-h-11 px-4 py-1.5 rounded-sm` (altura mínima 44; texto longo, mesmo sem espaços, quebra), marcado `livre` com `livre/12`. O hover só muda o chip desmarcado.
- Chips de múltipla escolha (status do ticket, repositórios): `role="checkbox"`, `h-11`, marcado com `Check` e cor `livre`; status do ticket em mono.

## Tabs (`components/ui/Tabs`)
Abas de uma mesma tela (história 24: "Leituras das conexões"). Montado sobre o Radix Tabs, que dá `tablist`/`tab`/`tabpanel`, `aria-selected`, `aria-controls`, foco por setas (←/→ trocam e marcam a aba), Home e End, e só monta o painel da aba marcada. A lista é nomeada (`aria-label`).
- Lista: `flex border-b border-line-subtle`. Aba: `min-h-11 flex-1 px-4 text-sm font-semibold text-fg-soft`, borda inferior de 2px (`-mb-px`); hover `surface-hover-2`; marcada: `border-accent text-fg` (o sublinhado marca, além da cor). Abaixo de `md` as abas dividem a largura (duas lado a lado, sem rolagem); de `md` em diante ficam com a largura do texto.
- Foco: o anel padrão (`accent`, 2px). Só a aba marcada entra na ordem do Tab; o painel (`tabIndex=0`) vem logo depois.
- Painel: `flex flex-col gap-4`, nomeado pela aba.
- A aba escolhida pode morar na URL (`?leitura=codigo|tarefas`, nuqs, `history: 'replace'`).

## Pagination (`components/ui/Pagination`)
"Anterior", os números e "Próxima" (chore 11, "Deploys recentes"). `<nav>` nomeado por quem usa (`label`); os números têm `aria-label="Página N"` e o atual, `aria-current="page"`. Com uma página só não aparece.
- Botões: `ghost` `row` (44px, `min-w-11`), número em mono; o atual na variante `current` (`accent` com fundo `accent/12`).
- Quais números (`pageWindow`, em `packages/shared`): até 7 páginas, todas; com mais, a primeira, a última, a atual e uma de cada lado, com `…` (`aria-hidden`) onde pula; um salto de uma página só mostra o número.
- Forma curta, quando o **contêiner** tem menos de 576px (`@max-xl`): só a primeira, a atual e a última, "Anterior" e "Próxima" só com a seta (o nome fica para o leitor de tela) e o texto "Página 5 de 20" embaixo.
- Desativado por `aria-disabled` (o foco não se perde): nas pontas e enquanto a página carrega (`busy`). Chegando numa ponta pelo botão dela, o foco passa ao número da página.

## Tabela / lista
Nas Configurações as linhas empilham em vez de rolar (ver "Configurações do projeto"). Cabeçalho 12px `fg-muted`; linhas 52–56px com borda superior `line-subtle`; hover `bg-surface`. Em largura estreita: caixa `overflow-x-auto` com `min-w-[620px]`. Histórico: `grid-cols-[56px_128px_1fr_84px]` (hora mono, ambiente, evento, origem em Tag), agrupado por dia ("Hoje · quarta, 25 nov").

## Stepper (onboarding)
Lista ordenada horizontal: caixa 32 com número mono (ou check verde se concluído), rótulo 14/600; ativo em `accent`, concluído em `livre`, pendente em `fg-muted`; linha de 1px entre etapas (`livre` se concluída). `aria-current="step"`.

## Busca global (⌘K)
`cmdk` em dialog: grupos **Ambientes**, **Tickets**, **Branches**, **Pessoas**; item com `EnvName inline`/mono + contexto; ↑↓ navega, Enter abre (ambiente → modal do ambiente), Esc fecha. Campo na nav (44px, placeholder "Buscar ambiente, ticket ou branch…", `kbd` ⌘K em mono). Estilo igual ao Select aberto.

## Menu lateral
`<aside aria-label="Menu lateral">`, `bg-surface-3 border-line-subtle`; expandido `w-sidebar p-3 gap-4`, recolhido `w-sidebar-collapsed px-2.5 py-3 gap-3`. Abaixo de `md`: aberto com a largura toda e borda inferior; recolhido não é exibido.
Item: altura 44, `rounded-sm`, texto 14/500 `fg-soft`, hover `bg-surface-hover`; ativo `text-accent bg-surface-hover` + `aria-current="page"`. Projeto atual (não é link) com `›` em acento e sub-itens com guia tracejada `line-dashed`. Nomes com `truncate` e `title`. (O bloco estático da equipe no alto saiu na navegação 03: ver "Grupo Equipe" abaixo.) "Novo projeto": item em `fg-muted` com `Plus`. "Recolher" no fim (`h-11`, fora da região que rola, borda `line`, `ChevronsLeft`, `aria-label="Recolher menu lateral"`).
A partir de `md`, os dois desenhos são `sticky top-[var(--nav-offset,4rem)] h-[calc(100dvh-var(--nav-offset,4rem))] self-start`; o miolo vai numa caixa `data-scroll-region` (`min-h-0 flex-1 -m-1 p-1 md:overflow-y-auto`, a folga de 4px para o anel de foco nas quatro bordas; sem `overscroll-contain`, que no Chrome prende a roda do mouse mesmo quando o miolo não tem o que rolar), com o grupo Equipe e o "Recolher"/"Expandir" abaixo. Expandido: largura por `--sidebar-width` (`min()` com `100vw - 480px`, mínimo `w-sidebar`).
Recolhido: alvos 44×44 (siglas, "Novo projeto", ícones das seções com `aria-label` e `title`, `ChevronsRight` "Expandir menu lateral"), a sigla da equipe na base (gatilho do painel da equipe), separadores de 28px. Sigla do projeto atual: `border-line-strong bg-surface-hover text-fg` + `aria-current="true"`. Botão de alternar sempre na nav.
Grupo "Configurações" (navegação 02): aberto, um `button` com a classe do item, `aria-expanded`/`aria-controls`, `ChevronDown` 16 (`ml-auto text-fg-muted`, `rotate-180` aberto, sem transição com movimento reduzido) e `text-accent` dentro de Configurações; lista de subitens (`NavLink`, item de 44 com `pl-[34px]`, sem ícone). Recolhido: o ícone é o `DropdownMenu.Trigger` (`aria-label="Configurações"`, `title`), e o `Content` (`side="right"`, `align="start"`, 240px, mesmas classes do menu do usuário) tem um rótulo 12/600 `fg-muted` "Configurações" e os subitens como `DropdownMenu.Item asChild` com `Link`; o atual com `aria-current="page"` e `text-accent`.
Grupo "Equipe" (navegação 03, `app/layout/TeamGroup`, itens em `TEAM_PAGES` de `features/team/utils/constants`): `nav aria-label="Equipe"` entre o miolo e o "Recolher". Aberto: `button` `min-h-11 w-full rounded-sm bg-surface hover:bg-surface-hover-2 px-2.5` com o nome (14/600 `fg`, `truncate`, `title`) e `ChevronUp` 16 (`ml-auto text-fg-muted`, `rotate-180` aberto); `text-accent` nas páginas da equipe. A lista (`NavLink` com a classe do item) vem antes do botão na larga e depois dele abaixo de `md`. Recolhido: o quadrado de sigla (`TEAM_SQUARE_CLASS`: 44px com `rounded-md`; `border-line-strong bg-avatar`; nome pelo conteúdo, sigla `aria-hidden` e o nome em `sr-only normal-case`; `border-accent text-accent` nas páginas da equipe) é o `DropdownMenu.Trigger`, e o `Content` usa `side="right"`, `align="end"` e o mesmo desenho do painel de Configurações, com o nome da equipe como rótulo. Sem projeto, o miolo do menu aberto mostra a dica 13px `fg-muted`.

## Visão geral da equipe (`features/team/`)
`TeamOverviewPage`: `PageHeader` (`~/equipe`, `h1` = nome da equipe), `dl` do endereço (13px; `dt` `fg-muted`, `dd` mono), e uma grade (`md:grid-cols-2`, `gap-5`, `max-w-[1000px]`) com dois `Panel` ("Membros" e "Conexões"). Cada um cuida do próprio carregando (`Skeleton` em `role="status"`), falha (ícone `TriangleAlert` laranja, texto e `RetryButton`) e vazio, e termina com o link (`Button` ghost `sm` como `Link`, `ArrowRight`). As linhas de conexão repetem o ponto de estado da página Conexões (`ConnectionStateDot`).

## Menu do usuário (`app/layout/UserMenu`)
Gatilho: botão 44×44 `rounded-full` com as iniciais da pessoa (`sigla`) sobre `accent` (texto `bg`); iniciais `aria-hidden` e o nome em `sr-only`. Cabeçalho: avatar 40px `rounded-full`, nome 15/600, e-mail e "Equipe <nome>" 12,5px `fg-muted`, `wrap-anywhere`; e-mail e equipe são a `aria-describedby` do painel (com a dica do limite de contas). Painel: `absolute right-0 top-[52px] z-40 w-80 bg-surface border border-line-strong rounded-md shadow-[0_16px_40px_rgb(0_0_0/.55)] p-1.5`. Itens `role="menuitem"` de 44px (ícone `fg-muted` 18 + rótulo 14/500 `fg-soft` + dica à direita 12.5px `fg-muted`), destacado `bg-surface-hover-2` com contorno de foco para dentro; desativado `text-fg-muted cursor-not-allowed` com a dica em texto (sem opacidade); separadores de 1px `line`; largura máxima `calc(100vw - 32px)`; nome e e-mail longos quebram linha. Usar Radix `DropdownMenu`. Sem Membros, Conexões ou troca de equipe (ver SCREENS.md); a troca de equipe, quando vier, usa o mesmo `menuitemradio` das contas. O painel limita a altura ao espaço disponível e rola inteiro (`max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto overscroll-contain`).

### Itens de conta (`app/layout/AccountMenuItems`)
Textos e comportamento em SCREENS.md > "Troca de conta". Só tokens existentes.

- Com 2 ou mais contas: `DropdownMenu.RadioGroup` com `aria-label="Contas"`; cada conta é um `RadioItem` com `flex min-h-[52px] w-full items-center gap-2.5 rounded-sm px-2.5 py-1.5`, mais as classes de cursor, foco e destaque dos itens.
- Marca: caixa `size-[18px] shrink-0` à esquerda em todas as contas (os textos se alinham); na atual, `ItemIndicator` com `Check` 18 `text-accent`, `aria-hidden`. A atual também tem o nome em `font-semibold text-fg`: forma e peso, não só cor.
- Texto: `flex min-w-0 flex-col leading-snug wrap-anywhere`; nome `text-sm font-medium text-fg-soft`, e-mail `text-[12.5px] font-normal text-fg-muted`. Inter, caixa original, sem reticências. Nome igual ao e-mail (conta sem nome): uma linha só.
- Com 1 conta: sem itens de conta; o nome e o e-mail estão no cabeçalho do menu.
- "Adicionar conta" (`Plus`) no limite: `disabled`, com a dica à direita "limite de 5 contas". O painel ganha `aria-describedby` apontando para a dica, porque as setas pulam o item.
- Item em andamento ("Sair", "Sair de todas as contas"): `aria-disabled="true"` (não `disabled`, que tira o foco), `text-fg-muted cursor-not-allowed`, rótulo mantido e dica à direita "saindo…". Os demais itens de conta ficam `disabled`, com o nome em `text-fg-muted`.

## Esqueleto (Skeleton)
`bg-avatar rounded` com `animate-pulse` (opacidade até .45); desligar com `motion-reduce`. Reproduzir as larguras do conteúdo real (nome 96×28, tag 56×22, campos 40–70%).

## Faixa de alerta (Banner)
`role="alert"`, `bg-[status]/10 border border-[status]/40 rounded-md p-4`, ícone + título 14.5/600 na cor + detalhe 13.5 `fg-soft` + ações à direita (altura 44).

Falhas de rede ou de envio usam `status="bloqueado"` (laranja). Aviso sem nova tentativa, que a pessoa dispensa (`AccountNotice`): a ação é `Button variant="ghost" size="sm"` "Fechar", com `aria-label="Fechar aviso"`. Em caixa estreita, o ícone fica acima do texto e as ações abaixo.

## Estado vazio (EmptyState)
Painel `border border-dashed border-line-strong rounded-lg bg-surface-2 min-h-[560px]`, conteúdo alinhado à esquerda em coluna de até 520px: ícone ou linha de comando, título 28/600, texto 15 `fg-soft`, ações, dica opcional.

Quando o painel é a página inteira, o título é `h1` (prop `headingLevel`; padrão `h2`) e quebra palavras longas (`wrap-anywhere`). Prop opcional `icon`: caixa 56×56 `rounded-lg bg-surface border border-line-strong text-fg-muted`, ícone 24 `aria-hidden`, no lugar da linha de comando.

## Paleta de busca (CommandPalette)
Dialog 640px, `rounded-lg`, campo de 56px; grupos com rótulo 12/600 `fg-muted`; itens de 48px; selecionado `bg-accent/10 text-accent`; rodapé com `kbd` (mono 11px, borda `line-strong`). Usar `cmdk`.

## Campo de ticket com busca (TicketField)
Em `src/components/env/`. Usado em Reservar e no campo do ticket do modal (fase 2, histórias 11 e 30). No modal: `hideLinkedLabel` (o rótulo "Ticket" só para leitor de tela), `readOnly` e `invalid` durante o envio e na falha. Telas: `App-Reservar`, `App-Reservar-Buscando`, `App-Reservar-Busca-Vazia`, `App-Reservar-Busca-Falha`, `App-Reservar-Ticket-Ligado`, `App-Ambiente-Ticket-Busca`, `App-Ambiente-Ticket-Ligado`. Só tokens existentes; a lista tem a aparência do Select aberto (`App-Select-Aberto`).

- **Sem conexão de tarefas** (a busca responde `available: false`): é o `Field` de hoje, sem ícone e sem lista.
- **Combobox** (padrão ARIA 1.2, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`): `Field` mono com ícone de lupa (`aria-hidden`) à esquerda; foco aberto com borda `accent` e anel `accent/15`. A busca sai 300 ms depois da última tecla e só com 2 caracteres ou mais.
- **Lista** (`role="listbox"`, `absolute`, `bg-surface border-line-strong rounded-md`, sombra do Select, até 264px com rolagem, no mínimo a largura do campo e no máximo `min(360px, 100vw − 80px)`): cada opção tem no mínimo 52px, a chave (mono 600) e o status numa `Tag` mono na primeira linha, e o título (Inter 13, `fg-soft`, reticências) na segunda. Opção ativa em `accent/10` com a chave em `accent`. ↑↓ movem, Enter escolhe, Esc fecha (e devolve o texto digitado), Tab sai sem escolher. Clicar escolhe.
- **Estados da lista** (linha única de 44px, numa caixa igual à lista mas fora dela e com `aria-hidden`; o texto é anunciado por uma região `role="status"` invisível, porque a lista só pode conter opções; Esc fecha o aviso antes do modal): "Buscando no gerenciador de tarefas…"; "Nenhum ticket encontrado para “…”. A chave digitada vale mesmo assim."; falha com ícone de alerta `bloqueado` e "Não foi possível buscar no gerenciador de tarefas. Digite a chave e o título."
- **Ligado** (ticket escolhido): no lugar dos campos, um bloco `bg-surface-2 border-line-strong rounded-sm` com ícone de elo `accent` (`aria-hidden`), a chave (mono 600) e o status (`Tag` mono, com "Status: " só para leitor de tela) na primeira linha e o título inteiro (quebra, sem reticências) abaixo; à direita (embaixo em tela estreita) o botão `ghost` "Digitar à mão" (44px), que volta aos campos de texto com os mesmos valores e o foco na chave. Dica abaixo: "Título e status vêm do gerenciador de tarefas e se atualizam sozinhos."
- Digitar sem escolher continua valendo: o ticket fica manual.

## SidebarResizer (`app/layout/`)
Alça de largura do menu lateral aberto, só na tela larga: `absolute inset-y-0 -right-1.5 w-3 z-10 cursor-col-resize touch-none`, linha de 1px `bg-line-strong` (hover e arraste: `bg-accent`; foco de teclado: sem anel, linha de 3px `bg-accent`). `role="separator"`, `aria-orientation="vertical"`, `aria-label="Largura do menu lateral"`, `aria-valuenow/min/max`, `tabIndex=0`. Props `width`, `max`, `onChange` (a cada passo), `onCommit` (ao soltar, tecla ou duplo clique) e `onReset`. Teclado: setas ±16 (Shift ±64), `Home`/`End`; duplo clique volta ao padrão. Durante o arraste, `body` fica com `user-select: none` e `cursor: col-resize`, desfeitos ao soltar, cancelar ou desmontar.
