# Menu lateral como menu do projeto — design

**Estado:** aprovada em 2026-12-10 · **Data:** 2026-12-10 · **Origem:** pedido do usuário em 2026-12-10 · **Spec afetada:** [navegação](2026-12-10-navegacao-configuracoes-design.md) (§2 e §3, "miolo do menu"), fase 1 ("Menu lateral")

## Intenção

Decisão de negócio: numa empresa, a pessoa trabalha num projeto por vez e troca pouco. O menu lateral deixa de ser o seletor de projetos e passa a ser **o menu do projeto aberto**; trocar de projeto fica só no select `~/projetos/` da nav, que continua sempre à vista. A troca fica de propósito menos à mão, e o menu fica mais limpo e com um sentido só.

## Objetivos

1. O menu lateral não lista projetos. Mostra o nome do projeto aberto e, como itens principais, **Board**, **Histórico** e **Configurações**.
2. Trocar de projeto: só pelo select da nav.
3. "Novo projeto" vira a **última linha do select**, depois de um divisor, e abre o mesmo `ProjectCreateModal`.

## Não objetivos

- Tela de projetos (lista com busca, cards): ideia para o futuro, não agora.
- Mudar a API, o modal de criação ou o que cada seção faz.
- Mudar o `/` (continua levando ao projeto padrão, ou ao vazio "Criar projeto").

## Anti-objetivos

- Ficar sem um jeito de criar projeto em algum estado (equipe vazia, carregando, erro).
- Regredir teclado ou leitor de tela no select: a linha "Novo projeto" precisa ser anunciada como ação, não como um projeto.
- Alterar a identidade visual: só tokens e componentes existentes.

## Abordagens consideradas

**Onde fica "Novo projeto"**

| | Como | Troca |
|---|---|---|
| **Dentro do select (escolhida)** | Última linha da lista, após divisor | Junto de onde se troca de projeto, sem ocupar a nav; pede cuidado de acessibilidade no select |
| Botão "+" ao lado do select | Quadrado de 44px na nav | Mais fácil de achar, mas sempre à vista para algo raro, e aperta a nav a 375px |
| Só na página inicial | Botão em `/` | O mais escasso, mas escondido |

**Quando entra**

| | Como | Troca |
|---|---|---|
| **História nova antes da 02 (escolhida)** | PR próprio; 02 e 03 já nascem sobre o menu novo | PR pequeno; ajustar os planos de 02 e 03 |
| Junto da 02 | Um PR só | A 02, já grande, fica maior |
| Depois das quatro | Não mexe nos planos | 02 e 03 desenham a lista de projetos para depois ela sair |

O usuário escolheu as duas primeiras opções em 2026-12-10.

## Design

**Menu aberto**
- Sai o bloco "Projetos" (lista, esqueleto, "Nenhum projeto.", erro e "Novo projeto").
- Dentro de um projeto: o nome do projeto como título (texto, não link, com `title` e reticências) e, abaixo, Board, Histórico e Configurações como itens principais (sem o recuo e a linha tracejada de hoje). `nav` com `aria-label="Seções do projeto"`; regras de `aria-current` iguais às de hoje (o drawer de ambiente mantém Board marcado).
- O bloco da equipe continua no topo até a história 03 movê-lo para o rodapé.

**Menu recolhido**
- Saem os quadrados dos projetos e o "+". Ficam a sigla da equipe e os ícones das seções.

**Fora de um projeto** (`/equipe/membros`, `/equipe/conexoes`, equipe sem projeto): o menu só mostra a equipe e o "Recolher". A história 03 preenche esse espaço com o grupo Equipe.

**Select da nav (`ProjectSelect`)**
- Opções: os projetos; um divisor; "+ Novo projeto", que abre o `ProjectCreateModal` (o modal passa a ser aberto a partir da nav; o `SideNav` deixa de importá-lo).
- Equipe sem projeto: o select fica **ativo** só para oferecer "Novo projeto" (hoje fica desativado). Carregando ou com erro: continua desativado.
- Escolher "Novo projeto" não muda o valor do select nem navega; fechar o modal sem criar deixa tudo como estava; criar leva ao board do projeto novo (comportamento atual do modal).

## Restrições

- `CLAUDE.md`: TDD, tokens, alvos ≥ 44px, ícones com `aria-hidden`/`aria-label`, pt-BR, dados fictícios, testes em `__tests__/`.
- O `Select` de `components/ui/` hoje só tem valores: a linha de ação exige estendê-lo (ou um primitivo do Radix com item de ação) sem quebrar os outros usos.

## O que toca

- **Código:** `SideNav.tsx`, `ProjectSelect.tsx`, `TopNav.tsx`, possivelmente `components/ui/Select.tsx`; `AppShell.tsx` se a passagem de props mudar.
- **Testes:** `SideNav`, `ProjectSelect`, `AppShell`, `ProjectCreateModal`; e2e `projects` (criar e trocar de projeto).
- **Docs:** esta spec; ajuste na spec da navegação (o "miolo do menu" passa a ser só as seções); `SCREENS.md` e `COMPONENTS.md`; telas `App-Casca*` em `docs/design/screens/`; README da navegação (história 05 antes da 02); planos das histórias 02 e 03 (o grupo Configurações e o rodapé partem do menu novo).

## Decisões minhas (o usuário pode corrigir)

- Número 05 para a história, executada antes da 02, para não renumerar nem quebrar links.
- Nome do projeto como título do menu, não link.
- Seções sem recuo, como itens principais.
- Fora de um projeto, o menu fica só com a equipe até a história 03.
- Select ativo com equipe vazia, só para "Novo projeto".

## Fica para quem constrói

- Como estender o `Select` para a linha de ação (e como o leitor de tela a anuncia).
- O desenho exato do título do projeto e do divisor no select, a 375px e em desktop.

## Critérios de sucesso

- Nenhum projeto listado no menu lateral, aberto ou recolhido; seções do projeto como itens principais.
- Trocar de projeto e criar projeto funcionam pelo select, só com teclado, a 375px e em desktop, incluindo a equipe sem projeto.
- Spec, telas e planos das 02 e 03 atualizados; portões verdes e parecer do revisor.
