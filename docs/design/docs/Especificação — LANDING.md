# .env — Landing page

Versão escolhida: **D — Protótipo único**, no artifact `.env — Landing page (3 variantes)` (https://claude.ai/artifact/6tnMsq2YU6gF9knwZKVTFT, artboard "D"; fonte em `project/Landing-D-Final.dc.html`). As variantes A, B e C ficam só como histórico.

Como em DESIGN.md: o artifact vence na **aparência**, este documento vence no **comportamento**. Tokens, tipografia, casing e acessibilidade seguem DESIGN.md, COMPONENTS.md e `tokens.css`. Aqui está só o que é específico da landing.

Stack: a mesma do app (React + Vite + Tailwind v4). Rota pública `/`, fora do layout do app (sem menu lateral nem nav do app).

## Princípios da landing
1. **Mesma linguagem do app.** Fundo escuro, mono nos dados e comandos, Inter no resto, cor = status (sempre com texto), scanline e linha de acento.
2. **Movimento a serviço da leitura.** Tudo que anima é CSS (scroll-driven animations). O único JS de scroll é o observador do "palco" (seção 3).
3. **Sem regra de negócio.** Os boards e cards da landing são apresentacionais, com dados fixos de exemplo (cortex, orion, quasar, atlas, vega; Marina F., Rafael S.; tickets PTL-xxx). Não consomem API. Onde aparecem, vem o rótulo "Dados de exemplo.".
4. **Degradar bem.** Sem suporte a `animation-timeline`, sem JS ou com `prefers-reduced-motion`, a página mostra o estado final de tudo e continua completa.

## Estrutura de arquivos sugerida
```
src/landing/
  LandingPage.tsx          // rota "/"
  landing.css              // keyframes e classes de movimento (abaixo)
  sections/ Hero.tsx  Problem.tsx  Stage.tsx  Steps.tsx  Bento.tsx  More.tsx  FinalCta.tsx
  parts/ LandingNav.tsx  BoardMock.tsx  StageCard.tsx  Footer.tsx
  data.ts                  // todo o conteúdo de exemplo, tipado
```
Reaproveitar `Button`, `Tag`, `EnvName` e `StatusText` do app quando possível. O card compacto do hero (texto de 12px, linhas de 52px de rótulo) pode ser `EnvCard` com prop `size="compact"` ou um `MockEnvCard` local. Não puxar lógica do app para dentro.

## Tokens e mapeamento
O protótipo usa nomes curtos para as variáveis. Na implementação usar os nomes de `tokens.css`:

| protótipo | token |
|---|---|
| `--bg` `--s` `--s2` `--s3` | `bg` `surface` `surface-2` `surface-3` |
| `--sh` `--sh2` `--av` | `surface-hover` `surface-hover-2` `avatar` |
| `--ln` `--ls` `--lsub` | `line` `line-strong` `line-subtle` |
| `--fg` `--fs` `--fm` | `fg` `fg-soft` `fg-muted` |
| `--livre` `--res` `--uso` `--blq` | `livre` `reservado` `uso` `bloqueado` |
| `--accent` | `accent` (padrão `#BEF264`, troca em runtime como no app) |

Nada de hex solto. Para tintas de status usar `color-mix(in srgb, var(--status) N%, transparent)` com `data-status`, como em `.env-card` e `.env-column`.

## Página: ordem das seções
Nav sticky → Hero (sticky, "cortina") → [bloco que sobe por cima] Hoje → Estados (palco) → Três passos → Recursos (bento) → Resto do dia a dia → CTA final → Footer. Âncoras da nav: `#hoje`, `#palco`, `#como`, `#recursos`, e `#comecar` no botão "Começar". Nas separações entre as seções 2/3 e 4/5 há a linha de acento (`.accent-line` com opacidade .4).

Container padrão das seções: `max-w-[1320px] mx-auto px-6`. Título de seção: `clamp(30px,4vw,48px)`, peso 700, `tracking-[-0.025em]`, `leading-[1.1]`. Cada seção abre com uma linha de comando em mono, cor `accent`, 14px (ex.: `$ cat hoje.txt`). Isso é elemento de terminal, não texto corrido.

### 0. Nav
Sticky, `z-30`, fundo `rgb(11 13 16 / .84)` com `backdrop-blur-[12px]`, borda inferior `line-subtle`, altura mín. 64px. Logo `.env_` (cursor piscando, `.cursor-blink`), links (altura 44, `fg-soft`, hover `surface-hover`), botão primário `> Começar` (variante `accent`). Quebra linha em tela estreita (`flex-wrap`). Barra de progresso de 2px na borda inferior: `scaleX` de 0 a 1 ligada ao scroll da página (só com suporte a `animation-timeline`; senão fica oculta).

### 1. Hero (cortina)
- `<section>` com `position: sticky; top: 0; z-index: 0; min-height: 780px`, fundo `radial-gradient(55% 55% at 78% 12%, accent 11%, transparent 70%)` sobre `bg`.
- Duas colunas com `flex-wrap`: texto `flex: 1 1 440px; max-width: 560px` e board `flex: 1.4 1 560px; min-width: 0`.
- Texto: linha `$ env status --project=portal`, H1 `clamp(38px,4.6vw,64px)` com a palavra "livre" em `accent`, parágrafo 18px `fg-soft`, botões `> Começar` (âncora para o CTA) e "Ver os estados" (ghost, âncora `#palco`).
- Board de mock: largura interna fixa de 920px, cortado à direita por `mask-image: linear-gradient(90deg,#000 70%,transparent)` (a ideia é "espiar" o board). Contém caminho `~/projetos/portal`, os 4 tokens de contagem (não clicáveis), "GitHub + Jira · sincronizado há 1 min" e 4 colunas (`env-column`) com cards compactos. Dados: ver "Conteúdo".
- O conteúdo do hero (`.away`) anima conforme o scroll da página: `opacity 1→.12`, `scale 1→.93`, `translateY 0→-28px`, no intervalo de scroll `0px → 640px`.
- A seção seguinte tem `position: relative; z-index: 2`, `rounded-t-[28px]`, borda superior `line-strong`, fundo `linear-gradient(180deg, surface-3, bg 700px)` e sombra `0 -48px 96px rgb(0 0 0 / .6)`. É ela que "sobe" cobrindo o hero. Todas as seções 2 a 8 ficam dentro desse mesmo bloco.

### 2. Hoje (problema)
Três cartões (GitHub, Jira, Slack), cada um com um mini terminal de 3 linhas mono e uma legenda. Abaixo, faixa tracejada na cor `accent`: `$ env status` + "Com o .env, é uma olhada no board.". Grid `repeat(auto-fit, minmax(280px, 1fr))`.

### 3. Estados (palco). A parte mais sensível
Layout: `flex-wrap`, gap 48. Coluna de textos à esquerda (`flex: 1 1 380px`), palco à direita (`flex: 1 1 460px`).

**Textos.** 4 blocos (`data-step="0..3"`), cada um com `min-height: 640px`, conteúdo centralizado na vertical: número mono, `[status]` na cor do status, título (`clamp(26px,3vw,36px)`) e parágrafo 17px. O bloco ativo fica com `opacity: 1` e `translateX(0)`. Os outros ficam com `opacity: .5` e `translateX(-12px)`, com `transition: opacity .5s, transform .5s`. Não baixar de .5: abaixo disso o contraste falha.

**Palco.** Fica **centralizado verticalmente na janela**, não colado no topo:
```css
.stage { position: sticky; top: clamp(88px, calc(50vh - 248px), 240px); }
```
O painel tem `min-height: 520px` para a altura não variar entre estados (senão ele "pula" ao trocar, e o centro muda). O `clamp` serve para o sticky não ir longe demais em viewport muito alto, como o canvas do protótipo. Margem superior do palco: 60px, para alinhar o centro do painel com o centro dos textos. Se mudar a altura do painel, recalcular: o `248px` é metade da altura do painel (520) + legenda (~30) − metade da nav (32).

**Sincronia.** Troca de status quando o **centro do bloco de texto cruza o centro da janela**. Um único `IntersectionObserver` com faixa de 2% no meio da tela:
```ts
useEffect(() => {
  const els = document.querySelectorAll<HTMLElement>('[data-step]');
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.step));
    }),
    { rootMargin: '-49% 0px -49% 0px' },
  );
  els.forEach((el) => io.observe(el));
  return () => io.disconnect();
}, []);
```
Estado inicial: `step = 0`. Os blocos são contíguos (sem vão), então sempre há um ativo. Se o observador não existir, fica no 0.

**Conteúdo do palco** (muda com `step`; tudo derivado de um array tipado em `data.ts`):
- Linha de 4 tokens (`livre`, `reservado`, `em uso`, `bloqueado`). O do estado atual fica com fundo `status/16`, borda `status/60`, texto `fg`. `transition: background .5s, border-color .5s`. Não são botões.
- Um único card `quasar` com `data-status` mudando. Borda tinteada com `transition: border-color .5s`. Linhas: Status, Ticket, Branch, Deploy, Serviços.
- Extras por estado: livre → botão `> Reservar ambiente` (azul, a cor de reservado; largura total); reservado → bloco Dev/QA; em uso → aviso laranja "O batch ainda está em main, fora da branch da feature." + Dev/QA e serviços `! 3/4 · batch diverge`; bloqueado → caixa de aviso `! Migração de banco em andamento`.
- Brilho de fundo: círculo de 440px, `blur(90px)`, `opacity .2`, na cor do status, com `transition: background .6s`. Borda tracejada do painel também acompanha a cor.
- Legenda "Dados de exemplo." abaixo.

**Mobile (≤ 900px):** o palco vai para cima (`order: 0`, `top: 72px`) e os textos rolam por baixo. Reduzir o painel se faltar altura.

**Acessibilidade do palco:** os textos dos blocos já contam a história por conta própria. Marcar o painel como `aria-hidden="true"`, porque os valores dele são ilustrativos e repetem o texto. Os 4 estados precisam estar legíveis para leitor de tela só pelos blocos de texto.

### 4. Três passos (`#como`)
Três cartões com número em caixa 32px (mono, `accent`), comando mono e texto: `$ env connect github`, `$ env connect jira`, `$ env status`.

### 5. Recursos (`#recursos`): "Do primeiro olhar à reserva, sem sair do board."
Bento de 6 colunas: tile largo (span 4) "Reservar, bloquear e liberar" + 4 tiles de span 2 (Busca ⌘K, Histórico por dia, Serviços alinhados, Edição manual sem perda). Em ≤ 900px tudo vira span 6. Tiles: `surface`, borda `line`, `rounded-2xl` (16px), padding 28, hover `translateY(-4px)` e borda `accent/50`. Os botões e chips do tile "Reservar" são **ilustrativos** (spans, não botões). O 4/4 e o "3/4 · batch diverge" seguem COMPONENTS.md (`✓` verde, `!` laranja, linha divergente com fundo `bloqueado/9`).

### 6. Resto do dia a dia
Quatro colunas (`auto-fit, minmax(240px, 1fr)`), cada uma com linha superior `line-strong`, glifo mono em `accent` (`⌘K`, `4/4`, `manual`, `log`), título e texto. Sem cartão.

### 7. CTA final (`#comecar`)
Centralizado, brilho radial de `accent` embaixo. `$ env init_` (cursor piscando), H2 "Pare de perguntar no canal." (`clamp(36px,5vw,64px)`), texto, botão `> Começar agora` e linha de confiança: "GitHub somente leitura. Token do Jira guardado criptografado." (vem do onboarding; não alterar sem conferir SCREENS.md).

### 8. Footer
`.env_` à esquerda; "Ambientes em um só lugar." à direita. Borda superior `line-subtle`.

## Movimento (landing.css)
```css
@keyframes rise  { from { opacity: 0; transform: translateY(36px); } }
@keyframes away  { to   { opacity: .12; transform: scale(.93) translateY(-28px); } }
@keyframes prog  { from { transform: scaleX(0); } }

.prog { display: none; }
@supports (animation-timeline: view()) {
  .rv   { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% entry 55%; }
  .away { animation: away linear both; animation-timeline: scroll(root); animation-range: 0px 640px; }
  .prog { display: block; animation: prog linear both; animation-timeline: scroll(root); }
}
@media (prefers-reduced-motion: reduce) {
  .rv, .away, .prog, .cursor-blink { animation: none !important; }
  /* e desligar as transições do palco, dos tokens, do card e dos tiles */
}
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
```
Regras de ouro: o estado **final** é o estilo normal do elemento e o estado inicial vive só no `from`. Nada começa escondido por CSS comum. `.rv` entra em quase todo bloco de seção (cabeçalhos, cartões, tiles, colunas). Usar `view()` e `scroll(root)` e não escutar `scroll` em JS. Nada de `vh` fora do `clamp` do palco.

Efeitos globais iguais ao app: `.scanline` fixo (z-50, `pointer-events: none`) e `.accent-line`.

## Conteúdo (copy final)
Casing: sentence case. Minúsculo só nos cabeçalhos de coluna `[livres]`, nos tokens de status e nos nomes de ambiente (`EnvName`, por classe, nunca por JS).

| Seção | Texto |
|---|---|
| Hero | H1 "Qual ambiente está **livre** agora?" · "O .env cruza GitHub e Jira e mostra, num board, o estado de cada ambiente: livre, reservado, em uso ou bloqueado. Sem abrir o GitHub, sem caçar ticket, sem perguntar no canal." |
| Hoje | "Hoje, descobrir se o ambiente está livre dá trabalho." · "São três lugares para olhar e uma pergunta no canal. E a resposta já pode estar velha quando chega." · cartões: GitHub "Olhar o último deploy de cada serviço, um por um." / Jira "Conferir o ticket e descobrir quem está testando." / Slack "Perguntar no canal e esperar alguém responder." |
| Estados | "Um ambiente, quatro estados." · "Role e acompanhe o mesmo ambiente passar por cada status. A cor muda junto, e o texto sempre diz o que está acontecendo." · passos: "Livre: pode usar." / "Reservado: alguém marcou." / "Em uso: o deploy conta a história." / "Bloqueado: pausa avisada." (textos curtos no artifact) |
| Passos | "Três passos e o board aparece." · "Você conecta as duas fontes. O .env descobre o resto a partir dos nomes de branch e dos tickets." |
| Recursos | "Do primeiro olhar à reserva, sem sair do board." |
| Resto | "E o resto do dia a dia." · Busca, Serviços alinhados, Edição manual, Histórico |
| CTA | "Pare de perguntar no canal." · "Conecte GitHub e Jira e veja o board do seu projeto." |

O texto completo de cada tile e cartão está no artifact. Copiar de lá para `data.ts` em vez de reescrever. As afirmações do copy vêm de SCREENS.md (regras de status, reservar/liberar/bloquear, edição manual, origem dos dados). Se uma regra do app mudar, revisar o copy correspondente.

Dados de exemplo do board do hero (1 livre, 1 reservado, 2 em uso, 1 bloqueado): `quasar` livre; `atlas` reservado há 3 h (PTL-519); `cortex` em uso (PTL-482, 4/4); `orion` em uso (PTL-455, `! 3/4 · batch diverge`); `vega` bloqueado ("! Migração de banco em andamento").

## Acessibilidade
- Âncoras e botões reais. Os elementos ilustrativos (chips de prazo, botões do tile "Reservar", tokens de contagem) são `span`/`div` e **não** recebem foco nem `role`.
- Alvos de toque ≥ 44px em tudo que é interativo (nav, botões 48px). Contraste ≥ 4.5:1: não reduzir opacidade de texto abaixo do que está especificado (o texto inativo do palco é `.5`).
- Um único `<h1>` (hero). Seções com `<h2>`, passos do palco com `<h3>`.
- Foco visível em `accent` (`:focus-visible` do `tokens.css`).
- Ícones decorativos com `aria-hidden`. Não usar emoji.
- Mock do board e painel do palco: `aria-hidden="true"`, com o conteúdo equivalente em texto nas seções.

## Responsivo
- Tudo é `flex-wrap` ou `grid auto-fit`; sem breakpoint além do de 900px (bento span 6 e palco em cima).
- O mock do hero mantém 920px e é cortado; em tela estreita ele aparece como uma faixa à direita do texto, empilhada abaixo.
- Testar em 1440, 1024, 768 e 390.

## Pendências (não implementar sem decidir)
1. **Destino dos botões "Começar" / "Começar agora".** Hoje apontam para âncoras. Definir: `/login` (sugestão, já existe em SCREENS.md) ou lista de espera.
2. **Nome do conceito "equipe/organização"** ainda não decidido. A landing quase não o usa; se aparecer, usar a mesma constante de i18n do app.
3. **Logo `.env_`** segue provisória.
4. **Preço, depoimentos, logos de clientes:** não existem; não inventar. A landing não os tem.

## Critérios de aceite
- A página completa carrega e é legível com JS desligado e com `prefers-reduced-motion: reduce`.
- Rolar do hero para "Hoje": o hero fica parado, esmaece e encolhe levemente enquanto a seção sobe por cima com cantos arredondados.
- No palco, o painel fica centralizado na janela durante toda a seção (em 1440×900 e 1280×720). Cada troca de status acontece quando o texto correspondente passa pelo centro da tela, sem trocar antes nem depois, e a altura do painel não muda entre estados.
- Em até 900px o palco fica em cima e os 4 estados continuam acessíveis pelos textos.
- Nenhum hex fora de `tokens.css`; nenhum `lowercase` aplicado por JS; mono só nos pontos definidos.
- Lighthouse de acessibilidade ≥ 95.

## Para o CLAUDE.md
```md
## Landing (/)
Leia docs/design/LANDING.md antes de mexer em src/landing. Referência visual: artifact ".env — Landing page", artboard D.
- Dados da landing são de exemplo (src/landing/data.ts); nunca ligar à API.
- Movimento só por CSS scroll-driven (landing.css); único JS de scroll é o IntersectionObserver do palco.
- Respeitar prefers-reduced-motion e o fallback sem animation-timeline.
```
