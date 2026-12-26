# Chore 11 — Paginação dos "Deploys recentes"

**Estado:** concluída em 2026-12-25 ([PR #160](https://github.com/oabnerwilliam/dotenv/pull/160); plano aprovado em 2026-12-10) · **Branch:** `chore/f2-paginacao-deploys-recentes` · **Depende de:** fase 2: 05, 07; nav 02 · **Spec:** fase 2, §5.4 (aviso do pipeline) · **Tela:** alterada (subpágina "Aviso do pipeline", `/p/:projeto/configuracoes/aviso-do-pipeline`, desde a nav 02) · **Origem:** pedido do usuário em 2026-12-10

## O problema

A lista "Deploys recentes" do painel do aviso do pipeline tem até 20 linhas, cada uma com ambiente, serviço, branch, três tags e a hora. O painel fica longo e empurra para baixo o painel seguinte ("Leitura do código", e depois "Leituras das conexões", história 24). Além disso, a API manda só os 20 mais novos, embora guarde até 500 por origem: dos outros não há como ver.

## Decisões do usuário (2026-12-10)

- **Paginação, e não "ver mais"** (a ideia do colapso foi descartada).
- **Os dois controles:** "Anterior" e "Próxima", e também números de página para pular direto.
- **5 deploys por página.**
- Registrada como **chore**, e não como história numerada.

## Como está hoje

- `PipelineNoticeService.get` (`apps/api/src/pipeline-notice/pipeline-notice.service.ts`) devolve `observations` com `take: OBSERVATIONS_SHOWN` (20, em `packages/shared/src/pipeline-notice.ts`) dentro da resposta de `GET /projects/:project/pipeline-notice`.
- `NoticeList` desenha a lista e o texto "Guardamos os 500 mais recentes de cada origem".
- O mesmo `usePipelineNotice` alimenta também o painel de leitura do código (o campo `reading`), o token e os trechos.

## Plano

### 1. Contrato (`packages/shared`)
- Troca `OBSERVATIONS_SHOWN` (20) por `OBSERVATIONS_PAGE_SIZE = 5`.
- `observationPageSchema`: `items` (`deployObservationSchema[]`), `page`, `pageSize`, `total` e `pages` (`max(1, ceil(total / pageSize))`).
- `observationPageQuerySchema` (a entrada): `page`, inteiro ≥ 1, com teto de segurança (500 × 2 origens ÷ 5 = 200). Valor inválido é recusado pelo servidor (400), nunca passa para o banco.
- `pipelineNoticeViewSchema` **perde** o campo `observations`. A lista passa a ter a própria consulta.
- Uma função pura `pageWindow(current, pages)` com a regra dos números exibidos (ver item 3), testada em `__tests__/`.

### 2. API (`apps/api/src/pipeline-notice`)
- Rota nova `GET /projects/:project/deploy-observations?page=N`, qualquer membro. A equipe vem de `@CurrentMember()`, nunca da URL; a consulta filtra por `teamId` e `projectId`.
- Mesma ordem de hoje (`receivedAt desc, id desc`), com `skip` e `take: 5` e um `count` (ao todo, 1.000 linhas no máximo por projeto).
- **Página além do fim** (o total encolheu pela limpeza das mais antigas): a API devolve a **última** página e o `page` real, em vez de lista vazia. A tela se ajusta.
- `PipelineNoticeService.get` deixa de buscar as observações.
- Testes de integração em `apps/api/test/`: ordem e tamanho da página, `total` e `pages`, última página parcial, página além do fim, `page` inválido (0, negativo, texto, acima do teto), lista vazia (`pages = 1`), isolamento entre equipes e entre projetos, membro comum consegue ler.

### 3. Interface (`apps/web`)
- **`Pagination`** em `components/ui/` (primitivo novo, reaproveitável pelo Histórico depois): `<nav aria-label="Paginação dos deploys recentes">` com "Anterior", "Próxima" e os números, o atual com `aria-current="page"`. Alvos ≥ 44px, foco visível, só tokens, botões desativados nas pontas (com `aria-disabled`, como as setas de ordenar). Os números levam `aria-label="Página N"`.
- **Quais números aparecem** (`pageWindow`): a primeira, a última, a atual e uma de cada lado, com reticências onde pula (`1 … 4 [5] 6 … 20`). Com até 7 páginas, todas. Abaixo de `md` a janela encolhe para a primeira, a atual e a última, e aparece o texto "Página 5 de 20". Ver a medida real a 375px no design.
- **`NoticeList`** passa a receber a página (e não a lista inteira), com a consulta própria, e mostra: a lista, o resumo "Mostrando 6–10 de 47 deploys" (`role="status"`, para leitor de tela) e a paginação. Com `pages = 1`, sem paginação.
- **Página na URL:** parser `avisosParser` em `lib/urlState.ts` (`?avisos=2`, nuqs, `history: 'replace'`); valor inválido volta à página 1. Fica na subpágina `/configuracoes/aviso-do-pipeline` (nav 02); o `?leitura=` da história 24 fica em outra subpágina.
- Dados do servidor no React Query, chave por projeto e página, com `placeholderData: keepPreviousData` para a lista não piscar nem encolher a cada troca. A chave fica sob a mesma raiz de `pipelineNotice`, e quem hoje invalida o painel (gerar token, "Atualizar agora") passa a invalidar também as páginas, para um deploy novo aparecer.
- **Estados:** carregando (`Skeleton` com a altura de 5 linhas, sem pulo de layout), erro com `RetryButton` (a lista falhar não derruba o resto do painel), vazio (o texto de hoje) e a troca de página (lista atual esmaecida e os botões desativados enquanto carrega).
- **Foco:** ao trocar de página por teclado, o foco **fica no botão** acionado (ou vai ao número equivalente, se o botão ficar desativado na ponta); o resumo `role="status"` anuncia a nova faixa.
- Texto de rodapé "Guardamos os 500 mais recentes de cada origem" continua.
- Testes de comportamento em `features/pipeline-notice/__tests__/` e `components/ui/__tests__/`: avançar, voltar e pular por clique e por teclado; botões das pontas desativados; janela de números e reticências; página vinda da URL; URL inválida; página que some (volta à última); erro da página com tentar de novo; lista vazia sem paginação; os testes atuais do painel continuam passando (os que citam `observations` na resposta do aviso mudam para a rota nova).

### 4. Design (`docs/design/`)
- Adaptar a tela do aviso do pipeline em `docs/design/screens/` (subpágina, desde a nav 02) com a lista paginada: estados carregando, erro, vazio, uma página só, primeira e última página; desktop e 375px; só tokens existentes. Anotar o `Pagination` em `COMPONENTS.md` e a tela em `SCREENS.md`.

### 5. Conferência
- `pnpm gates` e uso no navegador (Playwright), desktop e 375px, só com teclado, tentando quebrar: clique duplo em "Próxima", recarregar em outra página, `?avisos=999`, `?avisos=abc`, deploys novos chegando durante a navegação.
- Revisor no fim.

### Revisão do plano antes de implementar (2026-12-25, sessão autônoma)

O plano continua válido. Desde 2026-12-10 o painel ganhou os "Repositórios autorizados" (fase 4, 02) e a leitura do código foi para a subpágina "Leituras das conexões"; nenhum dos dois muda o que está acima. Ajustes:

- **Pendência trazida de `pendencias.md`** (portões da história 29): em `apps/api/test/pipeline-notice.int-spec.ts`, "sem token: estado vazio..." e "com token: só o prefixo..." estouraram os 5 s do Jest numa rodada completa com a máquina carregada. A suíte ganha um prazo maior.
- **Página acima do teto na URL** (`?avisos=999`): a API recusa acima de 200, então a tela limita o número a 200 antes de pedir e recebe a última página, como qualquer outro "além do fim".
- **A forma curta da paginação** vale pela largura do painel (consulta de contêiner), e não pelo `md` da janela: com o menu lateral aberto em 768px o painel é mais estreito que a janela. Nela, "Anterior" e "Próxima" mostram só a seta, com o nome para o leitor de tela.
- A [chore 06](06-ajustes-de-interface.md) quer trocar a mesma lista por uma tabela: não conflita.

## Limites conhecidos (a registrar no PR)

- A paginação é por **posição** (`skip`/`take`), não por cursor: se chegarem deploys novos enquanto a pessoa navega, a página seguinte pode repetir uma linha da anterior. A lista é só consulta, com no máximo 1.000 linhas, então o efeito é pequeno; o Histórico usa cursor porque cresce sem limite. Se incomodar, a [história 13](../fase-2/13-sync-na-interface.md) ou uma chore troca por cursor.
- A paginação não tem filtro por origem ("pipeline" ou "plataforma"); não foi pedido.

## Critérios de aceite

- [x] O painel mostra 5 deploys por página, do mais novo ao mais antigo, com "Anterior", "Próxima" e números de página.
- [x] Dá para chegar a qualquer um dos deploys guardados (até 500 por origem), e não só aos 20 mais recentes.
- [x] A página fica na URL; recarregar mantém a página; valor inválido volta à primeira.
- [x] Teclado completo, foco visível, alvos ≥ 44px, página atual anunciada, e sem rolagem horizontal a 375px.
- [x] Lista vazia, uma página só, carregando e erro tratados.
- [x] Portões verdes e parecer do revisor.
