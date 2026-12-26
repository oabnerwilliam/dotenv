# Chore 06 — Ajustes de interface

**Estado:** a planejar · **Só front** (sem mudança na API nem no contrato) · **Sem ordem fixa**

Pedidos do usuário em 2026-12-09, reunidos num PR porque mexem em telas já existentes e não mudam comportamento.

## O que entra

1. **Tabela de deploys recentes** (Configurações, painel do aviso do pipeline). Hoje `NoticeList` é uma lista; passa a ser uma tabela com colunas bem divididas (serviço, branch, commit, origem, data). Em 375px, cada linha vira um cartão empilhado. Estados vazio e carregando como hoje. Desde a [chore 11](11-paginacao-dos-deploys-recentes.md) a lista é paginada (5 por página, com consulta própria e `Pagination`): a tabela mantém a paginação, o resumo e os estados dela, e o ajuste vale também para o esqueleto de 5 linhas.
2. **Dica do campo "Tipo"** na criação e na edição de ambiente (`EnvironmentModal`): uma linha embaixo do campo explicando interno, externo e base (texto da spec da fase 1, §6). Também na tela de importação, onde o tipo é escolhido por linha, se couber.
3. **Dica da "Branch base"** no formulário de serviço, explicando que o serviço nessa branch nunca conta como divergente. Quando a história 22 chegar, o texto é ajustado para a lista.
4. **Cards do board mais compactos** (`EnvCard`): reduzir o espaço e agrupar informações para caber mais ambientes na tela. **Mudança visual grande volta para o usuário aprovar** (regra do projeto): ajustar `App-Board.html` e variações primeiro, mostrar, e só então implementar.

## Regras

- Desenho primeiro: ajustar os HTMLs em `docs/design/screens/` (desktop e 375px, só tokens existentes) antes do código.
- Só primitivos e tokens existentes; nenhum hex solto; alvos ≥ 44px; status nunca só por cor.
- Se o ajuste do card pedir informação nova ou mudar o que ele mostra, vira história à parte.

## Critérios de aceite

- [ ] A lista de deploys recentes é uma tabela semântica (`<table>`, cabeçalhos), com cartões em 375px.
- [ ] A dica do Tipo aparece na criação e na edição, ligada ao campo por `aria-describedby`.
- [ ] A dica da Branch base aparece no formulário de serviço.
- [ ] O card do board compacto foi aprovado pelo usuário e mantém todas as informações de hoje acessíveis.
- [ ] Portões verdes; conferência no navegador em desktop e 375px.
