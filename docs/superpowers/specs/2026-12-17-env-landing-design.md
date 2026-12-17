# Landing page no `/`

Design da landing do dotenv. **Estado:** aprovado em 2026-12-17.

A base é [Especificação — LANDING.md](../../design/docs/Especificação%20—%20LANDING.md) e o HTML [env-landing-D.html](../../design/screens/env-landing-D.html). Este documento registra **só o que muda** em relação a eles. Onde não diz nada, vale a especificação; o estilo segue `DESIGN.md`, `COMPONENTS.md`, `tokens.css` e as regras do `CLAUDE.md`.

## Por quê

Apresentar o dotenv a quem chega sem login. A fluidez é o requisito mais importante.

**Não é objetivo:** preço, depoimentos, lista de espera, SEO e imagem de compartilhamento, renderização no servidor, busca ⌘K.

**Seria um fracasso:** engasgar ao rolar; anunciar o que o app não faz; mudar o comportamento de quem já usa o app.

## Abordagens para o movimento

Medidas numa landing de teste simplificada, no Chromium, com o processador 4× mais lento (ms por quadro rolado; o limite para 60 quadros é 16,7). Não houve teste em celular real, Firefox ou Safari.

| Abordagem | JavaScript | Total | Observação |
|---|---|---|---|
| Só CSS (a da especificação) | 1,2 | 10,3 | A troca do card é seca; parada em navegador antigo |
| Só a troca do card com `motion` | 1,8 | 10,7 | Rolagem em CSS |
| Tudo `motion`, blocos aparecem uma vez | 3,7 | 12,0 | Perde o acompanhar da rolagem nos blocos |
| Tudo `motion`, preso à rolagem | 8,1 | 15,6 | Quase estoura o limite |

**Escolhida pelo usuário, um misto:** os blocos das seções acompanham a rolagem em **CSS**; o resto usa a **`motion`**, que o app já carrega (mais uns 4 kB). Essa combinação não foi medida como está; fica entre a segunda e a terceira linha, e é medida de novo na página real.

| O quê | Como |
|---|---|
| Blocos das seções | CSS, `animation-timeline: view()` |
| Cortina do topo e barra de progresso | `useScroll` + `useTransform` |
| Troca do conteúdo do card no palco | `AnimatePresence`, transição curta |
| Qual estado está ativo no palco | um `IntersectionObserver`, como na especificação |

Cuidado ao implementar: a `motion` só entrega a rolagem ao navegador quando o valor é `opacity` ou `transform` escrito por extenso (`'scale(0.93) translateY(-28px)'`, nunca `scale` e `y` soltos), sem função no `useTransform` e, quando há `offset`, num dos intervalos que o navegador conhece. Na cortina, o alvo é um marcador invisível de 640px no topo. Fora dessas condições ela roda em JavaScript a cada quadro, sem avisar.

Movimento reduzido: o CSS já é coberto pela regra global do `index.css`; as animações em JavaScript usam `usePrefersReducedMotion`.

## O `/`

- **Sem login:** a landing. Sem sessão guardada no navegador, ela aparece na hora, sem a tela de carregamento.
- **Com login:** como hoje, direto ao projeto. A landing é carregada à parte e não pesa para quem usa o app.
- **Ao sair pela tela inicial:** continua indo para `/login`, como hoje.
- "Começar" e "Começar agora" levam a `/login`.
- As outras rotas não mudam.

Muda: `/` sem login deixa de redirecionar ao login (ajustar os testes de unidade e os e2e que esperam isso).

## Cortina

- O topo só prende **depois de ter aparecido inteiro**. Na especificação ele prende desde o começo, e em janela mais baixa que ele (celular, notebook) a parte de baixo nunca apareceria. O esmaecer também só começa daí.
- O marcador da cortina compensa o `scroll-padding-top` do app, que o navegador desconta das animações presas à rolagem.
- Pelo teclado, focar um link já coberto pela cortina leva a página de volta ao topo.
- Com movimento reduzido, a cortina continua (é rolagem, não animação), sem esmaecer nem encolher, e a barra de progresso não aparece.

## Palco

Ajustes feitos na implementação:

- O texto que não está sendo lido fica mais apagado pela **cor**, e não por `opacity: .5`, que deixava o contraste em cerca de 3,3:1.
- O painel é compacto em telas estreitas (até 900px) e em janelas baixas; no celular deitado o palco não prende.
- Em telas estreitas, a faixa de leitura do observador é o meio do espaço que sobra **embaixo** do palco, e não o meio da janela.
- O brilho é um `radial-gradient` por estado, e só a opacidade muda; `filter: blur` e a troca de `background` redesenhariam a cada quadro.
- O painel tem a altura do estado mais alto (um card invisível reserva o espaço): sem isto, em cima dos textos ele os empurraria a cada troca.
- Em celular baixo (até 900px de largura e 760px de altura) os quatro tokens saem e o card aperta, para o texto lido caber embaixo do palco. Abaixo de 640px de altura o palco não prende: rola junto com os textos.
- Abrir `/#palco` rola até a seção depois que a landing carrega. Recarregar no meio de outra posição volta ao topo (ou à âncora): o navegador não restaura, porque o conteúdo chega depois.

## Conteúdo

- **Busca ⌘K sai**, porque não existe no app. Os recursos ficam com quatro blocos: "Reservar, bloquear e liberar" (4 colunas) e "Histórico por dia" (2); "Serviços alinhados" e "Edição manual sem perda" (3 e 3). "Resto do dia a dia" fica com três colunas.
- **Rodapé ganha os links** de Sobre, Privacidade e Termos (`PublicLinks`). O desenho não os tem, e o Google exige o link da política na página inicial.
- O texto segue o desenho, com `.env` como marca na tela. O título da aba é "dotenv".
- **Onde o desenho anunciava o que o app não faz, vale o app** (revisão de 2026-12-17):
  - o status do ticket **libera** o ambiente; quem marca "em uso" é o deploy fora da branch base;
  - serviço na branch base não diverge: o exemplo tem o `batch` em outra feature;
  - do Jira vem só o Dev (o QA é manual), e "restaurar" no exemplo é do Dev, não do ticket;
  - "livre" não depende da branch base;
  - os prazos são os do app ("24 horas", e não "1 dia").
- **A landing cita GitHub e Jira** (decidido em 2026-12-17). É a única parte do app que pode: o teste de neutralidade ganha uma exceção para ela e para o desenho dela.
- `$ env connect github` e afins são enfeite de terminal: o app não tem linha de comando.

## Componentes e arquivos

- Em `apps/web/src/features/landing/`: a página, as seções, as peças, `data.ts` e o CSS de movimento; testes em `__tests__/`.
- Reaproveitar `buttonClass`, `EnvName`, `Tag`, `Logo`, `.scanline`, `.accent-line` e `PublicLinks`.
- O card e as colunas são **versões de exemplo, locais**, com o mesmo visual (`.env-card`, `.env-column`). O `EnvCard` real depende de navegação e dados.
- Tailwind com os tokens; nenhum hex solto. A rolagem suave das âncoras vale só na landing.

## Testes e conferência

- Unidade: o que cada pessoa vê no `/` (com e sem login, ao sair), a troca de estado do palco, os links.
- e2e: 1440 e 375px sem rolagem lateral, teclado, movimento reduzido, acessibilidade.
- Fluidez: repetir a medição na página real e olhar no navegador antes de fechar cada etapa.
- Valem os critérios de aceite da especificação.

## Etapas

Cada uma é mostrada no navegador antes da seguinte.

1. Rota, topo e primeira dobra, parados.
2. Cortina e barra de progresso.
3. Palco dos quatro estados.
4. Passos, recursos e "dia a dia".
5. Chamada final, rodapé e conferência em 375px.

## Limites

- Com o cadastro de equipes fechado (`OPEN_TEAMS` desligado), um visitante que entrar não consegue criar equipe; só pedir para entrar em uma.
- A página só aparece com JavaScript. A especificação pedia legível sem ele, o que este app não oferece em nenhuma tela. Se a verificação do Google reclamar, converter para HTML.
- Sem `animation-timeline`, os blocos aparecem parados.
