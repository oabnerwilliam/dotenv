# 24 — Leituras das conexões (código e tarefas)

**Estado:** concluída (plano aprovado em 2026-12-10) · **Branch:** `feat/f2-24-leituras-das-conexoes` · **Depende de:** 07, 08, 11; nav 02 · **Spec:** fase 2, §5.4 e §9 · **Tela:** alterada (subpágina `/p/:projeto/configuracoes/leituras`, desde a nav 02)

Como membro, quero ver, nas Configurações, se o .env está conseguindo ler os deploys **e** os tickets da plataforma, para saber se confio no que o board mostra.

## Por que

A leitura de deploys mostra o estado de cada serviço no painel "Leitura do código". A consulta de tickets (história 11) grava `ticketsTriedAt` e `ticketsError` no projeto a cada rodada, mas nenhuma rota devolve esses campos e nenhuma tela os usa: se a credencial do gerenciador expirar, só aparece uma linha de log no servidor. Esta história dá à consulta de tickets o mesmo painel que a de código já tem. Os indicadores no board e no drawer continuam na [13](13-sync-na-interface.md), que passa a reaproveitar a API criada aqui.

## Decisões do usuário (2026-12-10)

- O painel "Leitura do código" vira **"Leituras das conexões"**, com duas abas: **Código** (o conteúdo de hoje) e **Tarefas**.
- A aba Tarefas mostra **uma linha por projeto**: é o que o sistema já guarda; por ticket exigiria mexer no banco e na leitura.
- A aba Tarefas tem **"Atualizar agora"** (só admin), como a de Código.
- O botão "Atualizar agora" ganha um **ícone de recarregar** (`RefreshCw`), nas duas abas, no lugar do glifo `>`.
- A aba escolhida fica na **URL** (`?leitura=codigo|tarefas`, nuqs), com Código como padrão.

## Plano

### 1. Contrato (`packages/shared`)
- `ticketReadingSchema` em `pipeline-notice.ts` (ao lado do `deployReadingSchema`): `available` (boolean), `connectionName` (string ou nulo), `ticketCount` (number: chaves distintas de ambientes ativos ligados ao gerenciador), `status` (`pending` | `ok` | `error`), `reason` (o mesmo vocabulário `deployReadingReasonSchema`, nulo se não falhou) e `readAt` (ISO ou nulo).
- Teste do esquema em `__tests__/`.

### 2. API (`apps/api/src/tickets`)
- `TicketSyncService.view(teamId, projectId)`: `available` quando a conexão de tarefas do projeto tem provedor com leitura (`readableTrackerProviderIds()`); `status` = `pending` se `ticketsTriedAt` é nulo, `error` se `ticketsError`, senão `ok`; `reason` vem de `ticketsError`; `readAt` de `ticketsTriedAt`. Nada de banco novo.
- `TicketSyncService.refresh(teamId, slug)`: lê o projeto na hora, **só admin**, pelo mesmo caminho do agendador (`readOne`, com a reserva no banco). Mesmo espaçamento mínimo da leitura de deploys (30 s): dentro dele, devolve o estado atual sem consultar a plataforma. Se outra instância já está lendo, devolve o estado atual.
- Rotas em `TicketReadingController`: `GET /projects/:project/ticket-reading` (qualquer membro) e `POST /projects/:project/ticket-reading/refresh` (`@AdminOnly()`). A equipe vem de `@CurrentMember()`, nunca da URL; toda consulta filtrada por ela.
- Testes de integração em `apps/api/test/`: estados `pending`, `ok` e `error` (com cada motivo); `available: false` sem conexão de tarefas ou com provedor sem leitura; contagem só de ambientes ativos ligados (`ticketOrigin: tracker`, sem arquivados); membro comum recusado no refresh; isolamento entre equipes; espaçamento mínimo do refresh; refresh sem ambientes ligados não chama a plataforma.

### 3. Interface (`apps/web`)
- **`Tabs`** em `components/ui/` (não existe primitivo): `role="tablist"`/`tab`/`tabpanel`, `aria-selected`, `aria-controls`, foco por setas, Home e End, alvos ≥ 44px, foco visível, só tokens. Testes de teclado e de ARIA em `ui/__tests__/`. Entra no `COMPONENTS.md`.
- **`ConnectionReadingsPanel`** (em `features/pipeline-notice/`) substitui o `CodeReadingPanel` na subpágina `leituras` (nav 02; a rota continua `/configuracoes/leituras`). O conteúdo da aba Código é o atual (`CodeReadingPanel` vira o corpo da aba); o título (`h1` da subpágina, desde a nav 02) e o rótulo do subitem no menu (`SETTINGS_PAGES`) passam a "Leituras das conexões".
- **Aba na URL:** parser `leituraParser` em `lib/urlState.ts` (`?leitura=codigo|tarefas`, valor desconhecido vira Código); quem grava usa `history: 'replace'`.
- **Aba Tarefas:** nome da conexão, "N tickets acompanhados", `Tag` com "Lido", "Falhou" ou "Aguardando a primeira leitura" (status nunca só por cor), o motivo em palavras de quem usa (texto próprio de tarefas, sem "repositório") e `<time>` relativo (`tempoRelativo`). Estados: carregando (`Skeleton`), erro com `RetryButton`, indisponível ("sem conexão de tarefas com leitura: escolha no painel Projeto"), sem tickets ligados ("nenhum ambiente segue um ticket do gerenciador") e atualizando.
- Dados do servidor no React Query (consulta própria da aba Tarefas, para o erro de uma não esconder a outra); a mutação de "Atualizar agora" grava a resposta no cache, como `useRefreshReading`.
- **Botão com ícone:** `Button` ganha a opção de ícone à esquerda (`RefreshCw`, `aria-hidden`, gira enquanto atualiza e respeita `prefers-reduced-motion`); as duas abas trocam o `prompt` por ele. Rótulos mantidos: "Atualizar agora" e "Atualizando…".
- Testes de comportamento em `features/pipeline-notice/__tests__/`: troca de aba por clique e por teclado, aba vinda da URL, cada estado da aba Tarefas, "Atualizar agora" só para admin, clique duplo, falha do refresh; os testes atuais do painel de código continuam passando.

### 4. Design (`docs/design/`)
- Adaptar a tela de Configurações em `docs/design/screens/` com o painel em abas: estados vazio, carregando, erro, desativado e foco; desktop e 375px; só tokens existentes. Anotar o `Tabs` em `COMPONENTS.md` e a tela em `SCREENS.md`.
- Em 375px as abas ficam lado a lado (são duas), sem rolagem horizontal.

### 5. Conferência
- `pnpm gates` e uso no navegador (Playwright), desktop e 375px, só com teclado; screenshots em `test-results/homologacao/`.
- Revisor no fim.

## Fora desta história

- Estado por ticket (exigiria mudar o banco e a leitura).
- Indicadores no board e no drawer, origem de cada dado e "Restaurar": [13](13-sync-na-interface.md).

## Ponto a conhecer

Quando um deploy preenche a chave de um ticket, a história 11 zera `ticketsTriedAt` para a consulta rodar logo. Nesse intervalo (até ~30 s) a aba Tarefas mostra "Aguardando a primeira leitura", mesmo que já tenha lido antes. É o comportamento certo (há uma leitura devida), e evitar isso pediria uma coluna nova. Não é tratado aqui.

## Entrega

- [x] **Contrato:** `ticketReadingSchema` em `pipeline-notice.ts`, com teste.
- [x] **API:** `TicketSyncService.view` e `refresh` (admin, espaçamento de 30 s, reserva no banco, sem chamar a plataforma sem ambientes ligados) e `TicketReadingController`; testes de integração em `apps/api/test/ticket-reading.int-spec.ts`.
- [x] **Interface:** `Tabs` (sobre o Radix Tabs, que o projeto já usa), `ConnectionReadingsPanel` com `CodeReadingTab` (o antigo `CodeReadingPanel`) e `TicketReadingTab`, `?leitura=` na URL, `RefreshReading` compartilhado e `Button` com ícone (`RefreshCw`).
- [x] **Design:** telas `App-Config-Leitura*.html` (Código e Tarefas, com todos os estados, desktop e 375px), `SCREENS.md` e `COMPONENTS.md`.
- [x] **Conferência:** `pnpm gates`, e2e `e2e/ticket-reading.spec.ts` (teclado, URL, axe, alvos, 375px) e screenshots em `test-results/homologacao/`.

Decisões da implementação:

- Sem ambientes ligados, "Atualizar agora" devolve o estado atual e **não grava a tentativa**: a aba mostra "Nenhum ambiente segue um ticket do gerenciador", sem "Lido" de uma leitura que não houve.
- O Radix avisa a troca de aba no clique e no foco (duas vezes, com o mesmo valor); gravar a mesma aba duas vezes na URL não tem efeito.
- Os rótulos "Leitura do código" nos specs e2e (`shell`, `pipeline-notice`) e nos mocks da casca passaram a "Leituras das conexões".
- Trocar a conexão de tarefas do projeto zera `ticketsTriedAt` e `ticketsError` (apontado pelo revisor): a aba não mostra a falha da conexão antiga com o nome da nova, e "Atualizar agora" lê já.
