# Movimento no app, começando pelo modal do ambiente — design

**Data:** 2026-12-17 · **Estado:** aprovado pelo usuário em 2026-12-17 · **Só front** (sem mudança na API, no contrato ou no banco)

## O que e por quê

O app passa a ter movimento fluido. A primeira entrega é o modal do ambiente: ele fica no meio da tela e entra e sai com animação. Outros modais e a troca de rotas vêm depois, sobre a mesma base.

**Objetivos**
- Modal do ambiente centralizado na vertical ([chore 16](../../backlog/chore/16-modal-centralizado.md)).
- Entrada e saída fluidas, com uma base que os próximos movimentos reaproveitam.

**Fora do escopo desta entrega**
- Modais menores (Reservar, Liberar, Bloquear, confirmações): posição e animação ficam como estão.
- Troca de rotas, menus, listas, avisos e cards.

**Seria um fracasso se:** o foco se perdesse; a animação atrasasse o uso; o modal continuasse "pulando"; ou quem pede movimento reduzido ainda visse animação.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| **A.** Biblioteca `motion` (`motion/react`) | Dependência nova, de dezenas de KB. Sabe animar a saída de algo que o React vai desmontar, e serve depois para as rotas | **Escolhido** (sugestão do usuário) |
| **B.** Só CSS | Sem dependência. O modal é desmontado pela troca de endereço, então a saída pediria controle próprio de presença; nas rotas fica bem mais trabalhoso | Descartado |
| **C.** View Transitions do navegador | Sem dependência, mas o suporte varia entre navegadores e há menos controle junto do diálogo do Radix | Descartado |

## Decisões do usuário (2026-12-17)

1. Centralizar o modal na vertical.
2. Entra de baixo para cima, com fade. **Sai voltando para baixo**, com fade.
3. **Altura fixa** na tela larga: trocar para Editar ou aparecer um aviso não move o topo nem o "Fechar".

## Modal do ambiente

### Posição e tamanho
- A partir de 768px: no meio da janela, na horizontal e na vertical, com altura `min(780px, 100dvh - 5rem)`. O número 780 é proposta, a acertar nas telas. O topo e o rodapé ficam; o corpo rola; com pouco conteúdo sobra espaço embaixo.
- Abaixo de 768px: tela cheia, como hoje.
- A moldura é o `LargeModal`, então a vitrine acompanha.

### Movimento

| | Painel | Scrim | Duração | Curva |
|---|---|---|---|---|
| Entrada | sobe 24px até o lugar, opacidade 0 → 1 | opacidade 0 → 1 | 250ms | desacelera no fim |
| Saída | desce 24px, opacidade 1 → 0 | opacidade 1 → 0 | 180ms | acelera no fim |

- Vale em tela larga e no celular, e também quando se abre por link direto.
- Vale para toda forma de fechar: X, Esc, scrim e voltar do navegador.
- **Movimento reduzido:** sem animação, abre e fecha na hora, como o resto do app já faz. A regra global de CSS não alcança animação em JavaScript, então isso precisa ser tratado.

### Comportamento
Rotas, textos, ações e destino do foco não mudam. Duas consequências da saída animada:
- o foco volta ao card **depois** da saída (180ms);
- durante a saída, o modal não responde: um segundo Esc ou clique não volta duas páginas.

## Base para os próximos

- Durações, curvas e deslocamento num arquivo só (`apps/web/src/lib/`), e registrados em `DESIGN.md`.
- Usar a forma leve da biblioteca (`LazyMotion` com `m.div`, o mesmo que `motion.div` com menos código) e separar a biblioteca num arquivo próprio do build se o principal passar do limite de 500 KB (`check-bundle`; hoje tem 389 KB).
- A CSP publicada não muda: este uso não cria `<style>` novo.

## Próximas etapas

As etapas 2 e 3 têm esqueleto (chores [17](../../backlog/chore/17-movimento-nos-modais.md) e [18](../../backlog/chore/18-movimento-entre-rotas.md)) e são planejadas quando chegar a vez.

| Etapa | O que | A decidir lá |
|---|---|---|
| 1. Modal do ambiente | esta | — |
| 2. Outros modais | `Modal`, `ConfirmModal`, `DiscardDialog` e os formulários que os usam, com o mesmo movimento | se também vão para o meio da tela; se a base vira um componente comum |
| 3. Troca de rotas | o conteúdo da página anima; a nav e o menu lateral ficam parados | decidido em "Troca de rotas", abaixo |

## Troca de rotas (etapa 3, decidida em 2026-12-24)

**Caminhos considerados** (o usuário comparou os dois primeiros num protótipo clicável):

| Caminho | Troca | Decisão |
|---|---|---|
| **A.** Só a página nova entra | Sem espera depois do clique; simples | **Escolhido** |
| **B.** A antiga sai, depois a nova entra | Mais contínuo, mas cada clique espera 180ms e é preciso segurar a tela antiga com o endereço já trocado | Descartado |

Para o A, CSS puro também bastaria. Fica a `motion`, decisão do usuário de 2026-12-17, com os valores no mesmo arquivo dos modais.

- Ao trocar, a página nova sobe 8px com fade, em 250ms, na curva de entrada do modal. Não há saída.
- **Primeira abertura** (também comparada no protótipo, entre sem animação, igual à troca, elementos caindo e "o app se monta"): os **elementos caem** um atrás do outro, feito em CSS. A recomendação era "o app se monta", por ser mais curta; o usuário preferiu a queda.
- **Entrar num projeto** também derruba as peças (decidido no mesmo dia, depois de ver o app rodando): ao trocar de projeto ou ao vir das telas da equipe. Dentro do projeto, as telas só sobem.
- Vale só dentro da casca (board, Histórico, Configurações, equipe e o início sem projeto). Login, onboarding e páginas públicas ficam como estão.
- Página nova começa no topo; o "Voltar" do navegador devolve a rolagem onde a pessoa estava (`ScrollRestoration` do react-router).
- Não animam: abrir ou fechar um ambiente, mudanças só na busca do endereço e o que aparece depois de a queda terminar.
- Movimento reduzido: sem animação.
- **Seria um fracasso se:** o clique parecesse mais lento; o foco se perdesse; uma página ou um card ficasse invisível; ou o board piscasse ao abrir um ambiente.

## Telas e documentos
- `docs/design/screens/App-Ambiente*.html`: modal no meio, com a altura fixa.
- `COMPONENTS.md` ("Modal largo") e `DESIGN.md` (movimento).

## Fica com quem implementa
Classes e curvas exatas, como o `AnimatePresence` se encaixa no `BoardPage` e no diálogo do Radix, e o que acontece ao passar de um ambiente direto para outro (a proposta é não animar essa troca).
