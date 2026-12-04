# 07 — Board e drawer

**Estado:** concluída · **Depende de:** 06 · **Spec:** §7, §8 · **Telas:** `App-Board*`, `App-Drawer*`

Como membro, quero ver o estado de todos os ambientes e os detalhes de cada um.

## Critérios de aceite
- [x] Quatro colunas (livres, reservados, em uso, bloqueados) com contagem.
- [x] Cards conforme `EnvCard`, nas variações por status.
- [x] Clicar num token de contagem destaca a coluna; clicar de novo limpa.
- [x] Clicar no card abre o drawer em `/p/:projeto/ambientes/:ambiente`; o link direto funciona.
- [x] O drawer mostra Ligado a, Serviços e Pessoas, com a origem de cada dado.
- [x] Esc, X e scrim fecham; o foco volta ao card.
- [x] Consistência: mesmo nome ou mesmo ticket alinham; todos nas próprias bases alinham.
- [x] Divergência aparece no card e no drawer, apontando o serviço; empate segue a spec §7.
- [x] Serviço sem branch aparece como "—" e não conta; validação desligada não gera aviso.
- [x] Estados vazio, carregando e erro (mantendo os últimos dados).
- [x] Botão atualizar; atualização a cada 30 s e ao focar a aba.
- [x] `calcularStatus` e `analisarBranches` em `packages/shared`, com testes (contratos no roteiro).

## Fora de escopo
As ações em si (08–10): nesta história os botões ainda não aparecem. "+ Novo" e "Criar ambiente" não são ações de status e entram.

## Plano de implementação

Conferido contra a `main` em `93393ef` (react-router 7.18, TanStack Query 5, radix-ui 1.8, `re2js` já instalado; `nuqs` ainda não: a última no npm é a 2.10.3, com `react-router` 7 nas dependências pares). Caminhos do web relativos a `apps/web/src/`.

### Limites desta história
- Não há tabela de reserva nem de bloqueio (09 e 10): a API devolve `reservation` e `block` como `null`, e nenhum ambiente sai reservado ou bloqueado. Essas variações são cobertas por testes com msw e aparecem na vitrine.
- Nenhuma tela grava branch, ticket, Dev ou QA (08): esses dados só existem se inseridos direto no banco (testes e `e2e/support/seed.ts`).
- `e2e/support/seed.ts` não existe ainda: é criado aqui.

### Ordem e paralelismo
1. **designer** (Tarefa 0) em paralelo com **dev-back** (Tarefa 1).
2. **dev-back**: Tarefa 2 (contrato em `packages/shared`).
3. Em paralelo: **dev-back** faz a 3; **dev-front** faz 4 (só precisa do contrato) e depois 5, 6 e 7 (precisam do desenho).
4. **dev-front**: a 8 (e2e) precisa da API e da tela. Os cinco portões rodam no fim.

### Decisões
Tomadas pelo orquestrador na sessão autônoma de 2026-11-29; vão no comentário do PR.

| # | Assunto | Decisão e base |
|---|---|---|
| D1 | Branch mostrada no card e no "Ligado a" quando os serviços diferem | A do primeiro serviço (na ordem) do grupo de referência. Segue a referência da spec §7. |
| D2 | `main` e `master` combinando quando há outros serviços fora da base | Valia na fase 1 (quem está na própria base formava um grupo). **Substituída em 2026-12-04** (fase 2, história 04): quem está na própria base é neutro e conta como alinhado. |
| D3 | "+ Novo" e "Criar ambiente" | "+ Novo" abre o modal "Novo ambiente" da 06 no próprio board. "Criar ambiente" do board vazio leva às Configurações, como no plano aprovado. |
| D4 | Esmaecer as outras colunas | `opacity-88` (a 85% o texto cai para 4.32:1; o limite é 87,5%) e reforço na coluna escolhida. A spec §8 vence o design. |
| D5 | Título do board | Mantém o `PageHeader` com `h1` "Board", como as outras páginas. |
| D6 | Pendências de foco na casca | Entram (Tarefa 7). |

### Contratos (`packages/shared/src/`)
`status.ts` já existe (`envStatusSchema`, `STATUS_LABEL`) e ganha `calcularStatus`, com a assinatura do roteiro (a API converte `usage` `free`/`in_use` para `livre`/`uso`). Novos: `consistency.ts` e `board.ts`, exportados em `index.ts`.

```ts
// consistency.ts
BRANCH_MAX = 255
analisarBranches(input /* do roteiro */): {
  total: number; alinhados: number; divergentes: string[];
  principal: string | null }   // nome do serviço cuja branch representa a referência (D1)

// ticket.ts
createTicketExtractor(pattern: string): (texto: string) => string | null  // compila uma vez; extractTicket passa a usá-lo

// board.ts
personSchema = { name: string, origin: originSchema }
actorSchema  = { userId: string, name: string, avatarUrl: string|null }
environmentViewSchema = {
  id, slug, name, type: envTypeSchema, githubEnvironment: string|null, version: int,
  status: envStatusSchema, statusSince: datetime, usage: 'free'|'in_use',
  ticket: { key: string|null, title: string|null, jiraStatus: string|null, origin } | null,
  dev: personSchema|null, qa: personSchema|null,
  services: { serviceId, name, baseBranch, order, branch: string|null, deployedAt: datetime|null, origin }[],
  mainServiceId: string|null,   // null sem nenhuma branch
  lastDeployAt: datetime|null,
  consistency: { total, alinhados, divergentes: string[] } | null,   // null se desligada ou total 0
  reservation: { id, by: actorSchema, expiresAt: datetime|null, note: string|null, createdAt: datetime } | null,
  block: { id, by: actorSchema, reason: string, description: string, forecast: datetime|null, createdAt: datetime } | null }
boardSchema = { environments: environmentViewSchema[], generatedAt: datetime }
```
Datas com `z.iso.datetime()`. `reason` é `string` até a história 10 restringir; até lá a interface mostra só a descrição.

**Mudanças em relação ao plano anterior:** `principal` é um campo a mais no retorno do roteiro (corrigir o roteiro no mesmo PR), porque o card precisa de uma branch e `{ total, alinhados, divergentes }` não diz qual; `statusSince` nunca é `null`.

**Rota:** `GET /projects/:project/board` → 200 `boardSchema`; admin e membro. Projeto inexistente, arquivado ou de outra equipe → 404 "Projeto não encontrado.". Nenhum `ErrorCode` novo.

### Tarefa 0 — Telas [designer]
Adaptar `docs/design/screens/App-Board*` e `App-Drawer*` à fase 1 e desenhar o que falta, em desktop e 375px, com dados fictícios.
- [x] Board: sem busca nem indicador de sync; botão atualizar (nome "Atualizar o board", normal e atualizando); linha de status com tokens (normal e pressionado) e destaque (D4); título (D5); "+ Novo" (D3).
- [x] Card: sem ticket, sem branch ou deploy ("—"), sem serviços, validação desligada, sem pessoas, nomes e textos longos; dois ou mais divergentes e muitos divergentes (texto do resumo). A frase sob os campos não pode supor "branch da feature" (a referência pode ser a base ou sair de um empate) e vale em qualquer status. Bloqueado mostra a **descrição** (`SCREENS.md` e história 10), não o motivo.
- [x] Vazio: sem "Importar do GitHub" nem contagem de environments; texto novo.
- [x] Carregando (colunas reais, contagem `–`, "Carregando ambientes"); falha **sem dados** (não desenhada); falha ao atualizar com dados (sem "Ver conexões" nem texto de sync).
- [x] Drawer nos quatro status e com divergência: sem Pull request, "build ok", subtítulos do Jira, rodapé e a frase "Reserve para começar" (as ações vêm depois); a coluna de ícone da tabela diz "alinhado" ou "diverge" e some com a validação desligada; Reserva e Bloqueio em "Ligado a"; Pessoas só com Dev e QA; vazios como "—"; projeto sem serviços; tabela em 375px; faixa de falha ao atualizar **dentro** do drawer (a do board fica atrás do scrim).
- [x] Aviso "Ambiente não encontrado" no board (não desenhado).
- [x] `SCREENS.md` (seção "Board e drawer (fase 1)": textos, nomes acessíveis, destino do foco; linha do board marcador), `COMPONENTS.md` e `docs/design/index.html`.
- [x] Commit `docs(design): telas do board e do drawer`.

### Tarefa 1 — Regras puras [back]
**Arquivos:** `packages/shared/src/{status,consistency,ticket,index}.ts`; `__tests__/{status,consistency,ticket}.test.ts`; o roteiro (campo `principal`).

**Algoritmo de `analisarBranches`:** considerar só serviços com branch (`null` ou vazia ficam fora). Se todos estão na própria base, todos alinhados. Senão, agrupar com união transitiva: mesma branch (texto exato), mesmo ticket, ou ambos na própria base (D2). Referência = maior grupo; empate → o que contém o ticket do ambiente (comparação sem diferenciar maiúsculas); novo empate → o que contém o serviço de menor `ordem`. `divergentes` = nomes fora da referência, na ordem dos serviços. `principal` = serviço de menor `ordem` da referência (D1). Branch com mais de `BRANCH_MAX` caracteres não passa pelo extrator de ticket (agrupa só por nome e base).

- [x] `status.test` `bloqueio vence reserva, que vence o uso`; `reserva com expiraEm igual ou anterior a agora é ignorada`; `expiraEm null vale`.
- [x] `consistency.test`: `quatro iguais ficam alinhados`; `nomes diferentes com o mesmo ticket alinham`; `a união é transitiva`; `main e master nas próprias bases alinham`; `bases diferentes formam um grupo mesmo com outros fora` (D2); `três na feature e batch na base: divergentes ['batch']`; `empate 2x2 decidido pelo ticket do ambiente, em qualquer caixa`; `sem ticket que desempate, vence o menor ordem`; `a ordem de entrada não muda o resultado`; `branch null fora do total`; `nenhuma branch: total 0 e principal null`; `principal é o de menor ordem da referência`; `regex inválida agrupa só por nome e base`; `branch acima de 255 não procura ticket`.
- [x] `ticket.test` `o extrator reutilizado devolve o mesmo que extractTicket`; os testes atuais continuam sem mudar.
- [x] Registrado na revisão da 06: `extractTicket` repete a busca a cada ocorrência vazia (um padrão como `(?:a*b|)` levou 2,3 s em 10 000 caracteres; até 255, menos de 10 ms). Nenhuma tela grava branch aqui; a entrada é da 08, cujo schema (até 200) já respeita o limite. Aqui vale a guarda de `BRANCH_MAX`, com o teste acima.
- [x] Commit `feat(shared): status e consistência de branches`.

### Tarefa 2 — Contrato do board [back]
**Arquivos:** `packages/shared/src/{board,index}.ts`; `__tests__/board.test.ts`.
- [x] `aceita um ambiente sem ticket, pessoas, branches, reserva e bloqueio`; `recusa status, origem e data inválidos`; `descarta campos a mais`.
- [x] Commit `feat(shared): contrato do board`.

### Tarefa 3 — API do board [back]
**Arquivos:**
- `apps/api/src/board/{board.module,board.controller,board.service}.ts`: resolve o projeto com `ProjectsService.findOwned(teamId, slug)` (que já traz `ticketRegex` e `validateConsistency`), carrega serviços e ambientes ativos e monta a resposta.
- `apps/api/src/environments/environment-view.ts`: `toView(environment, project: { ticketRegex, validateConsistency, services }, now): EnvironmentView` e o `include` do Prisma que ela exige; reutilizados em 08–10.
- `apps/api/src/app.module.ts`; `apps/api/test/board.int-spec.ts`.

**Regras:** `services` da resposta traz **todos** os serviços do projeto por `order`, com `branch null` onde não há linha em `environment_services` (linha de serviço de outro projeto é ignorada; origem `manual` sem linha). `dev`/`qa` são `null` sem nome; `ticket` é `null` com os três campos vazios. `analisarBranches` roda sempre (para `mainServiceId`); `consistency` é `null` se a validação estiver desligada ou o total for 0. `statusSince` = `usageSince` enquanto não há reserva nem bloqueio (09 e 10 passam a usar a criação deles). `lastDeployAt` = maior `deployedAt`. Hora pelo `Clock`.

- [x] `devolve só os ambientes ativos, por nome (pt-BR)`; `projeto sem ambientes devolve lista vazia`.
- [x] `traz todos os serviços na ordem, com branch null onde não há registro`.
- [x] `ticket, Dev e QA saem com origem, e vazios como null`.
- [x] `status segue o uso, com statusSince igual a usageSince`; `lastDeployAt é o maior deployedAt`.
- [x] `calcula a divergência com o padrão de ticket do projeto`; `validação desligada: consistency null e mainServiceId preenchido`.
- [x] `o número de consultas não cresce com o de ambientes`.
- [x] `isolamento`: outra equipe, projeto arquivado e slug inválido → 404; nada de outro projeto aparece.
- [x] Commit `feat(api): board do projeto`.

### Tarefa 4 — Base do web [front]
**Arquivos:**
- `package.json`: `nuqs@^2` (respeitar o `minimumReleaseAge`).
- `app/router.tsx`: `NuqsAdapter` (`nuqs/adapters/react-router/v7`) em volta da casca, dentro do roteador (ele usa os hooks do react-router, então não pode envolver o `RouterProvider`).
- `lib/urlState.ts`: `destaqueParser` = `parseAsStringLiteral` dos quatro status, com `shallow: false`. Sem isso o adaptador não avisa o react-router, e os links não carregariam o `?destaque` atual.
- `lib/tempo.ts`: `tempoRelativo(data: Date, agora: Date): string` ("agora", "há 40 min", "há 1 hora", "há 5 horas", "há 2 dias"; data no futuro → "agora") e `dataHora(data: Date, agora: Date): string` ("hoje, 09:03", "25/11, 09:03", com o ano se for outro).
- `lib/queryKeys.ts`: `board(userId, slug)`.
- `features/board/useBoard.ts`: `apiFetch` com `boardSchema`, `refetchInterval: 30_000`, `refetchOnWindowFocus: true`, mantém os dados em erro, `failedToLoad` e 404 atualizando a lista de projetos (como em `useSettingsResource`).
- `test/board.ts` (dados de mentira nos quatro status) e `test/server.ts`: resposta padrão `{ environments: [], generatedAt }`. Sem ela, todo teste que abre o board quebra com `onUnhandledRequest: 'error'`.
- `test/renderApp.tsx` e `test/setup.ts`: o adaptador lê `window.location`, que o roteador em memória não atualiza. Sincronizar na montagem e limpar depois de cada teste, ou usar o `NuqsTestingAdapter` (`nuqs/adapters/testing`) nos testes de componente. Confirmar no primeiro teste.

- [x] `tempo.test`: um caso por faixa e por singular; futuro; hoje, outro dia e outro ano.
- [x] `useBoard.test` `busca de novo a cada 30 s e ao focar a aba`; `mantém os dados quando a atualização falha`; `404 atualiza a lista de projetos`.
- [x] Commit `feat(web): consulta do board e estado na URL`.

### Tarefa 5 — Board [front]
**Arquivos:** `features/board/{BoardPage,StatusLine,EnvColumn,EnvCard,ConsistencyLabel,BoardStates}.tsx`; `features/settings/useEnvironments.ts` (criar também atualiza o board); `pages/dev/Vitrine.tsx` (cards nos quatro status e com divergência); `index.css` só se o desenho pedir.
**Produz:** `EnvCard({ env, actions?: ReactNode })`; `ConsistencyLabel` (reutilizado no drawer).

**Regras:** o `h1` aparece em todos os estados do board (testes existentes e o foco ao criar projeto dependem dele). Minúsculas dos tokens e cabeçalhos só pela classe `lowercase`; colchetes com `aria-hidden`. Nome do ambiente em `<EnvName size="md">` dentro de um link `card-link` com altura mínima de 44px (o teste e2e mede o link, não a área esticada) e com o `?destaque` atual no destino. Botão atualizar desativado só por `aria-disabled` durante a busca.

- [x] `BoardPage.test` `mostra as quatro colunas na ordem, com cards e contagens`.
- [x] `o token alterna aria-pressed, grava ?destaque e esmaece as outras colunas`; `valor desconhecido na URL não destaca nada`.
- [x] `EnvCard.test`: um caso por status (reservado com "há 3 horas"; bloqueado com a descrição; pessoas); `campos vazios`; `divergência nomeia os serviços no resumo e na frase`; `validação desligada não mostra o resumo`; `botão em actions não abre o drawer`.
- [x] `vazio leva a Configurações` (D3); `carregando com role="status"`; `falha sem dados mostra a faixa e "Tentar de novo"`; `falha com dados mostra a faixa e mantém os cards`.
- [x] `"+ Novo" abre o modal, e o ambiente criado aparece no board, com o foco de volta no botão` (D3). Nome acessível de cada botão conforme o desenho.
- [x] `Atualizar busca de novo, mantém o foco e ignora o segundo clique`.
- [x] `card focado que muda de coluna numa atualização mantém o foco` (o elemento é recriado; usar `useRescueFocus`); se o ambiente sumir, o foco vai ao `h1`.
- [x] Atualizar `ProjectScope.test` (procura "Board em construção").
- [x] Commit `feat(web): board de ambientes`.

### Tarefa 6 — Drawer [front]
**Arquivos:** `features/environment/{EnvironmentDrawer,LinkedSection,ServicesTable,PeopleSection,OriginTag}.tsx`; `app/router.tsx` (rota de layout com o `BoardPage`, índice vazio e filha `ambientes/:ambiente`, para o board continuar montado); `components/ui/Drawer.tsx`; `app/layout/SideNav.tsx`.
**Produz:** `EnvironmentDrawer`, sem `footer` nesta história (08–10 o preenchem por status).

**Regras:** os dados vêm do `useBoard` (não há rota de um ambiente só). Enquanto o board não tem dados, o drawer não abre: valem o carregando e a falha do board. Slug que não está na lista, depois de terminada a busca, volta ao board (`replace`) com o aviso. Fechar volta ao board mantendo o `?destaque`: `navigate(-1)` se o drawer foi aberto por um card; senão `replace`. Origem em `Tag` ao lado de cada dado preenchido (reserva e bloqueio: "Manual"); vazio não tem origem. Tabela de serviços com semântica de tabela e sem rolagem horizontal da página.

- [x] `Drawer.test` `focusOnClose troca o destino do foco`.
- [x] `EnvironmentDrawer.test` `link direto abre o drawer`; `o card abre; X, Esc e scrim fecham`; `voltar do navegador fecha`; `fechar mantém o destaque`.
- [x] `fechar devolve o foco ao card`, inclusive quando ele mudou de coluna com o drawer aberto.
- [x] Pendência da revisão da 02: aberto por link direto, o drawer não tem origem para devolver o foco. O `Drawer` aceita `focusOnClose` (como o `Modal`, via `useReturnFocus`) e o foco vai ao card do ambiente; sem card, ao `h1`. Teste: `link direto, fechar, foco no card`.
- [x] `ambiente inexistente mostra o aviso e volta ao board`; `ambiente que some numa atualização faz o mesmo`.
- [x] `mostra Ligado a, Serviços e Pessoas com a origem` (caso por status, com reserva e bloqueio de mentira); `o aviso de divergência nomeia o serviço e a linha é marcada`; `ticket, pessoas e branch vazios mostram "—"`; `validação desligada não gera aviso`; `falha ao atualizar aparece dentro do drawer`.
- [x] `SideNav.test` `com o drawer aberto, Board continua como página atual` (menu aberto e recolhido; hoje o `end` do `NavLink` tira a marca).
- [x] Commit `feat(web): drawer do ambiente`.

### Tarefa 7 — Foco na casca [front] (D6)
**Arquivos:** `app/layout/SideNav.tsx`, `features/projects/ProjectNotFound.tsx` ou a casca.
- [x] Movida de `pendencias.md` (PR #18): clicar no link de um projeto no menu lateral aberto deixa o foco no `body`, porque o link vira o item do projeto atual. Usar `focusTitleOn`. Teste: `escolher outro projeto no menu leva o foco ao título`.
- [x] Movida de `pendencias.md` (homologação da 06): se outra pessoa arquiva o projeto, a tela vira "Projeto não encontrado" e o foco cai no `body` (no board, com card ou drawer focado; nas Configurações, com modal aberto). Teste: `projeto que some com o foco na página leva o foco ao título`, nos dois casos.
- [x] Commit `fix(web): foco ao trocar de projeto pelo menu e ao projeto sumir`.

### Tarefa 8 — Ponta a ponta [front]
**Arquivos:** `e2e/support/seed.ts`, `e2e/board.spec.ts`, `e2e/vitrine.spec.ts`.
**Produz:** `seedProject(options)`: depois da equipe criada pela tela, insere por `pg` no banco `_test` serviços, ambientes (uso, ticket, Dev, QA) e branches do projeto. Os ids vêm do próprio seed (`gen_random_uuid()`): o padrão `uuid` do Prisma não existe no banco. 09 e 10 acrescentam reservas e bloqueios.
- [x] `board mostra colunas, contagens, alinhados e divergência`.
- [x] `destaque fica na URL e sobrevive a abrir e fechar o drawer`.
- [x] `abrir pelo teclado, fechar com Esc e voltar ao card`; `link direto, fechar, foco no card`.
- [x] `Atualizar mostra um ambiente inserido por fora`.
- [x] `em 1280px e 375px, board (com e sem destaque), drawer, vazio e modal sem violações do axe, alvos de 44px e sem rolagem horizontal da página`.
- [x] `e2e/projects.spec.ts` e `settings.spec.ts` continuam verdes.
- [x] Commit `test(e2e): board e drawer`.

### Revisor e homologador
- Revisor: isolamento da rota; consultas constantes; nada de dado de outro projeto na resposta; foco nunca no `body`.
- Homologador: livre, em uso e divergência precisam de dados inseridos no banco (usar o seed); reservado e bloqueado só pela vitrine. Teclado, 375px, link direto, falha de rede com board e drawer abertos, duas abas (arquivar ambiente e projeto com o drawer aberto).
