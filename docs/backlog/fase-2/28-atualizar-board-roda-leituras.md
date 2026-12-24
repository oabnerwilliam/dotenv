# 28 — "Atualizar o board" roda as leituras e a regra do merge

**Estado:** concluída · **Branch:** `feat/f2-28-atualizar-board-roda-leituras` · **Depende de:** 07, 11, 12, 24 (todas concluídas) · **Spec:** fase 2, §7 e §8 ("Liberação automática"), §5.3 · **ADR:** [0017](../../adr/0017-liberacao-pelo-pr-lembra-a-branch-de-feature.md) · **Tela:** alterada (linha de status do board e aba Código das Leituras) · **Decidido em 2026-12-11** (pedido do usuário) e **2026-12-23** (planejamento)

Como admin do projeto, quero que o ícone "Atualizar o board" confira de uma vez os PRs mesclados, os deploys e os tickets, e me diga o que liberou e o que falhou, para eu não esperar o relógio do agendador nem abrir três telas.

## O problema

O usuário testou as duas regras de liberação em 2026-12-11. A do status do ticket funcionou na hora. A do PR mesclado só liberou quase 5 minutos depois, pelo agendador: `MergeReleaseService.readDue()` só é chamado pelo agendador, "Atualizar agora" só lê deploys e o ícone do board só refaz `GET /board`.

No planejamento apareceu um segundo problema: quando o pipeline reimplanta a base no ambiente depois do merge, a regra não tem mais branch para perguntar e o ambiente nunca é liberado.

## Decisões (usuário)

De 2026-12-11:
1. O ícone "Atualizar o board", para **admin**, roda as três leituras, cada uma sem derrubar as outras.
2. Membro continua só recarregando o board.
3. Ordem: **regra do merge, deploys, tickets**. *Mudada em 2026-12-23, na revisão (decisão 11).*
4. Falha de uma leitura aparece como aviso, dizendo qual não foi conferida. "Na dúvida, não libera" continua valendo.
5. Liberação aparece como mensagem, com o nome do ambiente (`<EnvName>`), na linha de status. O Histórico recebe o evento como quando o agendador libera.
6. Uma história só.

De 2026-12-23:
7. Uma rota nova no servidor faz as três leituras na ordem.
8. A regra do merge **lembra a última branch de feature** de cada serviço e só libera quando todos os PRs foram mesclados ([ADR 0017](../../adr/0017-liberacao-pelo-pr-lembra-a-branch-de-feature.md)).
9. O "Atualizar agora" da aba **Código** das Leituras também roda a regra do merge e diz o que liberou.
10. `RELEASE_CHECK_INTERVAL_SECONDS` passa a valer **60** por padrão (era 300).
11. **Na revisão:** a ordem é **deploys, regra do merge, tickets**. Sem os deploys lidos (falha ou outra instância lendo), a regra do merge não roda: um deploy novo ainda não visto seria liberado pelo PR da branch anterior.

Propostas no planejamento, valem se o plano for aprovado:
- A regra do merge disparada pelo botão respeita o mesmo espaçamento de **30 s** das outras leituras e só roda com a regra ligada no projeto.
- A mensagem conta também os ambientes liberados pelo status do ticket.
- O servidor responde em até **90 s** pelo conjunto (o navegador desiste em 100 s). O que não terminar entra como não conferido e continua rodando.
- "Última conferência" no painel Regras continua na [história 13](13-sync-na-interface.md).

## Critérios de aceite

- [x] Admin aciona o ícone e o PR mesclado libera o ambiente na hora, com mensagem e evento no Histórico.
- [x] Depois de a base ser reimplantada no ambiente por um deploy, o PR mesclado da branch anterior ainda libera.
- [x] Um serviço que voltou para a base sem merge segura o ambiente.
- [x] Reservado e bloqueado não mudam; membro não dispara leitura externa; outra equipe não alcança o projeto.
- [x] Cada leitura que falha é citada no aviso, e as outras seguem.
- [x] Aba Código: "Atualizar agora" libera e diz o que liberou.
- [x] Teclado completo, 375px, anúncio por leitor de tela.

# Plano de implementação

**Objetivo:** um clique do admin confere PRs, deploys e tickets e mostra o resultado; a liberação pelo PR funciona mesmo depois de a base ser reimplantada.

**Arquitetura:** regra pura e contratos em `packages/shared`; uma coluna nova em `environment_services`, gravada pelo `ObservationApplier` e apagada quando o ambiente fica livre; um módulo `refresh/` orquestra os três serviços que já existem, com um prazo único; o front troca o `refetch` do admin por uma mutação.

**Restrições:** interface em pt-BR; nomes de ambiente por `<EnvName>`; só tokens e componentes existentes; testes em `__tests__/` ou `apps/api/test/`; dados fictícios; consultas filtradas pela equipe; log só com ids e tipo do erro; commits sem `Co-Authored-By`.

**Execução:** na sessão principal, com TDD, e o `revisor` no fim (`CLAUDE.md`).

## Foco da revisão

1. Deploy de feature e da base do mesmo serviço **na mesma rodada** de leitura: a lembrança não pode se perder (tarefa 2).
2. Lembrança de um uso anterior do ambiente não pode liberar o uso atual (tarefas 2 e 3).
3. Clique duplo ou dois admins juntos: uma consulta só à plataforma (tarefa 3).
4. Plataforma lenta além do prazo: a resposta chega a tempo e a liberação ainda acontece (tarefa 4).
5. Ambiente já parado antes da migração: sem lembrança, sem consulta, sem erro (tarefa 3).

## Tarefa 1 — Regra e contratos (`packages/shared`)

**Arquivos:** `src/auto-rules.ts`, `src/pipeline-notice.ts`, `src/board.ts`, `src/__tests__/auto-rules.test.ts`.

**Produz:**
```ts
branchDoPr(service: { branch: string | null; origin: Origin; featureBranch: string | null },
           baseBranches: readonly string[]): string | null

refreshStepSchema = z.enum(['merge', 'deploys', 'tickets'])                        // RefreshStep
boardRefreshSchema = z.object({ released: z.array(z.string()), failed: z.array(refreshStepSchema) }) // BoardRefresh
codeRefreshSchema = deployReadingSchema.extend(boardRefreshSchema.shape)        // CodeRefresh
```

- [x] Testes de `branchDoPr` (falhando): visível fora da base → a visível, com qualquer origem; visível na base com origem `pipeline` ou `code` → a lembrada; na base com origem `manual` → `null`; na base sem lembrança → `null`; lembrada que hoje é base → `null`; sem branch visível → `null`.
- [x] Implementar e passar os schemas.
- [x] Commit: `feat(fase 2): regra e contratos da conferência sob demanda`.

## Tarefa 2 — A lembrança da branch

**Arquivos:** `apps/api/prisma/schema.prisma` e migração `*_branch_lembrada` (`EnvironmentService.featureBranch String? @map("feature_branch")`; a tabela já tem RLS), `environments/release-columns.ts`, `environments/environments.service.ts` (Liberar e edição de uso para livre), `environments/expiration.service.ts`, `tickets/ticket-sync.service.ts`, `merge-release/merge-release.service.ts`, `pipeline-notice/observation-applier.ts`, `apps/api/test/feature-branch.int-spec.ts` (novo).

**Produz:** `forgetFeatureBranches(tx: Pick<Prisma.TransactionClient, 'environmentService'>, environmentId: string): Promise<void>`, chamado na mesma transação de todo caminho que deixa o ambiente livre.

**Na migração:** preencher a lembrada dos serviços de ambientes em uso que hoje mostram, vinda de deploy (`branch_origin` diferente de `manual`), uma branch fora da base. Sem isso, o próximo deploy da base esqueceria quem está em uso agora.

**Regra no aplicador:** grava a lembrada sempre que um deploy que valeu (a mesma condição que alimenta `latest`) é de branch fora da base, mesmo que outro da base venha depois na rodada. Depois de `markInUse`, o serviço cujo último deploy é da base, num ambiente que continua livre e sem reserva nem bloqueio, perde a lembrada.

- [x] Testes (falhando), com os deploys entrando pelo leitor de deploys e a plataforma falsa:
  - `deploy de feature grava a lembrada; o deploy da base por cima a mantém`;
  - `feature e base do mesmo serviço na mesma rodada, ambiente em uso por outro serviço: a lembrada fica`;
  - `branch digitada à mão não impede gravar a lembrada`;
  - `deploy da base num ambiente livre apaga a lembrada`; `num ambiente reservado, mantém`;
  - um teste por caminho que libera (Liberar, uso editado para livre, expiração, status do ticket, PR mesclado): `a lembrada fica nula`.
- [x] Migração, helper e aplicador.
- [x] Commit: `feat(fase 2): guarda a última branch de feature de cada serviço do ambiente`.

## Tarefa 3 — A regra do merge: lembrança, sob demanda e 60 s

**Arquivos:** `merge-release/merge-release.service.ts`, `config/env.ts`, `apps/api/.env.example`, `infra/producao/.env.example`, `apps/api/test/merge-release.int-spec.ts`.

**Consome:** `branchDoPr`, `featureBranch`. **Produz:**
```ts
export interface ReleaseOutcome { released: string[]; failed: boolean }  // nomes dos ambientes
releaseNow(teamId: string, projectId: string): Promise<ReleaseOutcome>
```

`releaseNow` usa os mesmos filtros de `readDue` (regra ligada, conexão legível, algum ambiente em uso), a mesma reserva no banco e 30 s desde `releaseTriedAt`; fora disso devolve vazio sem consultar. `failed` quando alguma consulta de PR não respondeu ou a conferência lançou.

- [x] Testes (falhando):
  - `todos na base com lembrança e PRs mesclados: libera`;
  - `um voltou para a base sem merge e o outro foi mesclado: não libera`;
  - `base sem lembrança: não consulta a plataforma`;
  - `base digitada à mão: ignora a lembrada`;
  - `releaseNow libera sem esperar o intervalo e devolve o nome`;
  - `releaseNow duas vezes ao mesmo tempo, ou em menos de 30 s: uma consulta por branch`;
  - `plataforma fora do ar: failed verdadeiro e nada liberado`;
  - `regra desligada: vazio, sem consulta`; `projeto de outra equipe: vazio, sem consulta`.
- [x] Implementar; padrão do intervalo 60 em `env.ts` e nos dois exemplos.
- [x] Commit: `feat(fase 2): regra do merge confere sob demanda e depois do deploy da base`.

## Tarefa 4 — A rota que orquestra

**Arquivos:** criar `apps/api/src/refresh/{refresh.module,refresh.controller,refresh.service}.ts` e `apps/api/test/refresh.int-spec.ts`; apagar `deploy-reader/deploy-reader.controller.ts` (a rota muda de arquivo, não de endereço); alterar `tickets/ticket-sync.service.ts`, `tickets/tickets.module.ts` (exportar `TicketSyncService`), `deploy-reader/deploy-reader.module.ts`, `app.module.ts`. `refresh/` importa `MergeReleaseModule`, `DeployReaderModule`, `TicketsModule` e `ProjectsModule`; nenhum deles o importa (sem ciclo).

**Produz:**
```ts
// ticket-sync.service.ts
refreshWithReleases(teamId: string, slug: string): Promise<{ released: string[]; failed: boolean }>
// refresh.service.ts
deadlineMs = 90_000                                   // os testes encurtam
refreshBoard(teamId: string, slug: string): Promise<BoardRefresh>
refreshCode(teamId: string, slug: string): Promise<CodeRefresh>
```
Rotas, `@AdminOnly()` e `200`: `POST /projects/:project/refresh` e `POST /projects/:project/deploy-reading/refresh`.

`failed`: `merge` pelo `ReleaseOutcome`; `deploys` quando a leitura está disponível e algum serviço está em erro; `tickets` quando a consulta está em erro ou a lista de status da regra não veio; qualquer passo que lance ou não termine no prazo. O prazo estourado não cancela a fila.

- [x] Testes (falhando):
  - `libera pelo PR e responde com o nome`; `libera pelo status do ticket e responde com o nome`;
  - `confere o merge antes dos deploys` (ordem das chamadas falsas);
  - `falha nos deploys não impede os tickets; failed traz só deploys`;
  - `projeto sem conexões: released e failed vazios`;
  - `prazo estourado: responde com o passo em failed e a liberação termina depois`;
  - `membro recebe 403; slug de outra equipe, 404`, nas duas rotas;
  - os testes de `"Atualizar agora"` em `deploy-reader.int-spec.ts` continuam passando.
- [x] Implementar.
- [x] Commit: `feat(fase 2): rota que confere PRs, deploys e tickets de uma vez`.

## Tarefa 5 — Board

**Arquivos:** telas `docs/design/screens/App-Board-Liberado.html` e `App-Board-Leitura-Falhou.html` (antes do código), `docs/design/docs/SCREENS.md`; criar `apps/web/src/features/board/useBoardRefresh.ts` e `apps/web/src/components/env/ReleasedNames.tsx`; alterar `features/board/StatusLine.tsx`, `test/board.ts`, `features/board/__tests__/BoardPage.test.tsx`.

**Produz:** `useBoardRefresh()` (mutação `POST /projects/:slug/refresh`, `SLOW_REQUEST_TIMEOUT_MS`, `networkMode: 'always'`; ao terminar, invalida `pipelineNotice` e `ticketReading`) e `ReleasedNames({ names: string[] })`.

**Comportamento (só admin; membro como hoje):** clique → mutação, depois `refetch` do board, também se a mutação falhar. Ícone gira e ignora cliques durante os dois.

| Resultado | Linha `role="status"` | Aviso (`Banner status="bloqueado"`, abaixo da linha) |
|---|---|---|
| Durante | "Atualizando o board…" | — |
| Nada liberado, sem falha | "Board atualizado." (só leitor de tela) | — |
| Liberou | ":nome liberado." / ":a e :b liberados." / ":a, :b e :c liberados.", visível até o próximo clique ou a saída do board | — |
| Falha parcial ou das três | a de cima | "Nem tudo foi conferido" · "Não foi possível conferir :lista. Na dúvida, nada é liberado. Tente de novo em instantes." (lista: "os PRs mesclados", "os deploys", "os tickets") |
| O pedido falhou | vazia | "Não foi possível conferir as leituras" · mensagem de `displayError` |

- [x] Testes (falhando): uma linha da tabela por teste; `membro: não chama a rota e recarrega o board`; `clique duplo envia um pedido só`; `o foco continua no botão`.
- [x] Telas, depois a implementação.
- [x] Commit: `feat(fase 2): "Atualizar o board" confere as leituras e diz o que liberou`.

## Tarefa 6 — Aba Código das Leituras

**Arquivos:** tela `docs/design/screens/App-Config-Leitura-Liberado.html`, `SCREENS.md`; `features/pipeline-notice/{CodeReadingTab,RefreshReading,usePipelineNotice}.ts(x)`, `test/pipelineNotice.ts`, `__tests__/CodeReadingTab.test.tsx`.

`useRefreshReading` passa a ler `codeRefreshSchema`, grava no cache só `{ available, services }` e invalida o board. `RefreshReading` ganha `summary?: BoardRefresh`: com liberação, "Leitura atualizada. :nome liberado." (`ReleasedNames`); com `failed`, o mesmo aviso do board. A aba Tarefas não muda.

- [x] Testes (falhando): `mostra o ambiente liberado`; `avisa quando os PRs não foram conferidos`; `sem liberação, só "Leitura atualizada."`.
- [x] Implementar.
- [x] Commit: `feat(fase 2): aba Código diz o que a regra do merge liberou`.

## Tarefa 7 — Ponta a ponta e documentos

- [x] `e2e/board.spec.ts`: admin aciona pelo teclado e vê "Board atualizado."; com a resposta interceptada (`page.route`), vê a mensagem de liberado e o aviso, em desktop e 375px.
- [x] Spec da fase 2: §7 (linha de status e aba Código) e §8 ("Liberação automática": o botão também dispara; a branch lembrada).
- [x] `pnpm gates e2e/board.spec.ts e2e/pipeline-notice.spec.ts` (há migração: usar `--all` na dúvida); conferir no navegador (desktop, 375px, só teclado).
- [x] Commit: `docs(fase 2): spec e telas da conferência sob demanda`.

## Ajustes da revisão

- Ordem das leituras trocada (decisão 11).
- Desbloquear um ambiente que estava livre também esquece a branch lembrada.
- O resultado da última conferência fica no banco (`projects.release_failed` e `tickets_release_failed`): um pedido dentro dos 30 s repete a falha em vez de dizer que conferiu. Outra instância lendo conta como não conferido.

## Trazido das pendências

- `deploy-reader.int-spec.ts`, "ler de novo não repete nem mistura", falhou uma vez com a máquina carregada (história 09 da fase 3). Se repetir nesta história, investigar.
- "Ambiente com todos os serviços na base fica em uso sem liberação" (história 12): resolvida pela tarefa 2.
