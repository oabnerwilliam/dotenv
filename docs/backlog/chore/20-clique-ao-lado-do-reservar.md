# Fix 20 — No card livre, a área ao lado do "Reservar" abre o ambiente

**Estado:** a planejar · **Só front** · **Branch:** `fix/clique-ao-lado-do-reservar` · **Depende de:** nada · **Tela:** sem mudança visual (card do board) · Relato do usuário, 2026-12-26.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como pessoa que usa o board, quero clicar em qualquer lugar do card fora dos botões e abrir o ambiente, para o card responder por inteiro.

## Direção

- 2026-12-26 (usuário): no card de ambiente livre, o espaço ao lado de "Reservar" não é clicável, como se a caixa do botão invadisse o lado.

## Como está hoje

Causa provável, lida no código e **ainda não reproduzida no navegador**:

- A faixa dos botões, `<div className="card-action …">` (`features/board/EnvCard.tsx`), ocupa a largura toda do card.
- `.card-action` (`apps/web/src/index.css`) tem `position: relative; z-index: 1`, e por isso fica por cima do `.card-link::after`, que cobre o card para abri-lo.

## A ver no planejamento

- Reproduzir antes de corrigir.
- Deixar a faixa sem capturar o clique (`pointer-events` na faixa e nos filhos) ou encolhê-la até o conteúdo?
- Vale o mesmo para os cards com mais de um botão e para os outros status.
- Cobrir com e2e clicando ao lado do botão: o jsdom não vê o CSS.
