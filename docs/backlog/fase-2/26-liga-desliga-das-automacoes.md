# 26 — Liga/desliga das automações por projeto

**Estado:** concluída (2026-12-26, [PR #161](https://github.com/oabnerwilliam/dotenv/pull/161); plano aprovado em 2026-12-11, revisto em 2026-12-26) · **Branch:** `feat/f2-26-liga-desliga-das-automacoes` · **Depende de:** chore 07 (concluída; não bloqueou: a janela do "mesmo deploy" não vira opção); nav 02 (concluída) · **Spec:** fase 2, §7 (Configurações > Regras), §8 (status automático); história 19 (ticket pela branch), história 20 (Dev pelo ticket) · **Tela:** alterada (Configurações > Regras) · **Decidido em 2026-12-11** (era pendência; plano em 2026-12-11)

Como admin de um projeto, quero ligar ou desligar as automações que preenchem o ambiente sozinhas, para a equipe que prefere controlar algo à mão não ter que desfazer o que o sistema fez.

## Antes de implementar (2026-12-23)

Duas histórias passaram à frente e mudam o que este plano supõe:

- **[29](29-regras-em-secoes.md):** a página Regras vira três seções, cada uma com o seu salvar. "Automações" entra como uma **quarta seção**, entre "Liberação automática" e "Branches e reserva", com botão próprio ("Salvar automações"), e não no formulário e no "Salvar" únicos da decisão 1. Ajustar a tarefa 6.
- **[25](25-deploy-em-ambiente-reservado.md):** o deploy já não preenche o ticket com reserva aberta, e a passagem de reservado para "em uso" preenche, tanto no "Usar" quanto no vencimento com deploy sem resposta. Decidir se o interruptor "ticket pela branch" vale nessa passagem (proposta: vale; o ponto é `ticketFromBranches`, em `environments/branch-ticket.ts`) e se "Dev acompanha o responsável" vale na busca do responsável feita pelo "Usar" (`assigneeForUse`, em `environments.service.ts`). Ajustar os testes da tarefa 4: o caso "deploy em ambiente reservado ainda preenche" já não existe, e `fillTickets` já ignora ambientes com reserva aberta.

### Revisto em 2026-12-26 (usuário)

- **Ticket pela branch desligado não preenche em lugar nenhum:** nem no deploy, nem no "Usar", nem no vencimento com deploy sem resposta.
- **Dev desligado no "Usar" de um reservado sem Dev:** o ambiente entra em uso sem Dev; o responsável é buscado e fica só como detectado, com "Restaurar".
- **Seção própria** (29): "Automações", entre "Liberação automática" e "Branches e reserva", com "Salvar automações".
- A pendência da chore 08 (ticket do vencimento sem a busca na hora) toca em `expiration.service.ts`, mas aumenta o escopo: fica em `pendencias.md`.

## Decisões

Do esqueleto (2026-12-11):

- **Três opções por projeto**, todas **ligadas por padrão** (o comportamento de hoje não muda para ninguém):
  1. Deploy passa o ambiente livre para "em uso" (`markInUse`, `deployMarcaEmUso`).
  2. Preencher o ticket pela branch deployada (`fillTickets`, `ticketParaPreencher`).
  3. Dev segue o responsável do ticket no gerenciador (`aplicarResponsavel`).
- Por **projeto**, não por ambiente. Uma coluna por opção no projeto, campo no contrato (`packages/shared`).
- **Ficam fixas** (garantem dados consistentes): só deploy mais novo muda o detectado; deploy anterior à liberação não reabre o ambiente; não sobrescrever o que alguém digitou; não marcar "em uso" um ambiente reservado ou bloqueado; deploy na branch base não marca "em uso" ([chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md)); limite de 200 caracteres da branch.
- A janela do "mesmo deploy" (`SAME_DEPLOY_WINDOW_MS`, chore 07) só vira opção se os dados reais mostrarem que varia entre projetos.
- Lista de branches que não marcam "em uso" (`develop`, `release/*`): fora; só se uma equipe pedir.

No planejamento (usuário, 2026-12-11):

1. **Onde:** um bloco novo **"Automações"** na página **Configurações > Regras**, ao lado de "Liberação automática" (a spec, §7, já põe o status automático em Regras). Sem subpágina nova. Mesmo formulário, mesmo "Salvar", mesma versão (`rulesVersion`) e mesmo aviso de "Descartar alterações?".
2. **Quem altera:** só admin, como a liberação automática. Qualquer membro vê (interruptores desativados).
3. **Desligar vale dali em diante:** nada do que a automação já preencheu é desfeito. Religar também não reprocessa o passado; age no próximo deploy ou na próxima consulta.
4. **Dev desligado:** a consulta continua lendo o responsável e guardando o **detectado**, mas não troca o Dev visível. Quando o Dev difere do responsável, o drawer mostra o responsável ao lado com **"Restaurar"** (o mesmo de hoje), e a pessoa decide.
5. **Ticket pela branch só em ambiente que não está livre** (status exibido diferente de "livre"). Livre quer dizer que ninguém está usando, e Liberar já apaga ticket, Dev e QA. Isso vale com as automações ligadas ou não, e corrige o caso que existe hoje: um deploy antigo lido de novo deixa o ambiente livre, mas preenche o ticket. Com "deploy marca em uso" ligado, o ambiente livre passa a "em uso" antes, e o ticket continua sendo preenchido como hoje.

### Decisão técnica (sem mudar o que a pessoa vê, além do "Restaurar")

- **Dev de origem "tarefas" com a opção desligada:** quando a consulta vê que o responsável mudou e o Dev é de origem `tracker`, o Dev visível fica como está e a origem passa a `manual` (ele não acompanha mais o gerenciador). Sem isso, um Dev "tarefas" antigo ficaria desatualizado sem "Restaurar" (que só aparece para Dev manual). A troca de origem não vira evento (o nome não mudou), como já acontece quando só o detectado muda. Assim, nem o drawer nem o "Restaurar" precisam saber da opção do projeto.

## Como está hoje

- `ObservationApplier.apply` (`apps/api/src/pipeline-notice/observation-applier.ts`) chama `markInUse` e depois `fillTickets`, sempre. `fillTickets` ignora ambientes com reserva aberta (25) e não olha o resto do status: preenche em ambiente livre (deploy antigo), bloqueado ou em uso.
- `TicketSyncService.save` (`apps/api/src/tickets/ticket-sync.service.ts`) chama `aplicarResponsavel` para todo ambiente ligado ao gerenciador.
- `aplicarResponsavel`, `devDetectadoDiverge` e `restaurarDev` em `packages/shared/src/dev-detected.ts`; `deployMarcaEmUso` em `auto-rules.ts`; `ticketParaPreencher` em `ticket-from-deploy.ts`.
- Regras: colunas do `Project` (`schema.prisma`), `rulesSchema` / `rulesResponseSchema` (`packages/shared/src/settings.ts`), `RulesController` (GET para todos, PUT `@AdminOnly`), `RulesService` (`RESPONSE_FIELDS`, `rulesVersion`). Na tela, `RulesPanel.tsx` (formulário, `fieldset disabled` para membro) e `ReleaseRulesFields.tsx` (o bloco "Liberação automática", modelo do bloco novo).
- `pendencias.md`: nada toca nos arquivos desta história.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** três interruptores em Configurações > Regras, ligados por padrão, que a API respeita no deploy e na consulta dos tickets.

**Arquitetura:** três colunas booleanas no `Project` (padrão `true`), expostas no contrato das Regras. A API lê as três no começo da aplicação de deploys e da consulta de tickets e pula a automação desligada. As regras puras ganham o parâmetro que as liga e desliga; quem grava continua sendo a API.

**Tecnologias:** Prisma (migração), NestJS, Zod, React Hook Form, Vitest, Jest, Playwright.

### Restrições globais

- Nomes: colunas `auto_mark_in_use`, `auto_fill_ticket`, `auto_follow_assignee`; campos `autoMarkInUse`, `autoFillTicket`, `autoFollowAssignee`. Todas `NOT NULL DEFAULT true`.
- Nenhuma tabela nova (o RLS do `projects` já vale). Nenhuma mudança no board, no drawer ou no histórico além do "Restaurar" que passa a aparecer pela decisão 4.
- O `teamId` continua vindo só do `@CurrentMember()`; PUT das regras continua `@AdminOnly`.
- Só tokens existentes; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.

### Foco da revisão

1. **Padrão ligado:** projeto existente e projeto novo se comportam exatamente como hoje (todos os testes atuais passam sem mudar expectativas, exceto o ticket em ambiente livre).
2. **Ticket só fora de "livre":** a condição usa o status exibido (reserva e bloqueio abertos contam), lido depois do `markInUse` da mesma rodada.
3. **Dev desligado:** detectado continua atualizado; Dev visível nunca muda sozinho; Dev "tarefas" vira manual só quando diverge; "Restaurar" funciona.
4. **Isolamento:** as opções de um projeto não afetam outro projeto da mesma equipe nem de outra equipe.
5. **Concorrência:** a opção é lida dentro da transação que já trava o projeto (`lockProject`), então salvar as regras no meio de uma rodada vale para a próxima, nunca pela metade.

---

### Tarefa 1: Spec, histórias vizinhas e design

**Arquivos:**
- Modificar: `docs/superpowers/specs/2026-12-01-env-fase2-design.md` (§7, linha de Regras: "status automático, ticket e Dev automáticos (liga/desliga)"; §8, "Status automático": "ligado por padrão; o admin pode desligar, junto com o ticket pela branch e o Dev pelo ticket"; e a regra do ticket pela branch: "só em ambiente que não está livre").
- Modificar: `docs/backlog/fase-2/19-ticket-pela-branch-deployada.md` (nota: desde a 26, não preenche em ambiente livre e respeita a opção).
- Modificar: `docs/backlog/fase-2/21-botao-usar.md` e `25-deploy-em-ambiente-reservado.md` (nota em "A ver no planejamento": o ticket pela branch na passagem de reservado para "em uso" respeita `autoFillTicket`; a busca do responsável na hora respeita `autoFollowAssignee` e, desligada, só guarda o detectado; com `autoMarkInUse` desligado, a 21 não precisa decidir o que o deploy faz com ambiente sem Dev).
- Criar: `docs/design/screens/App-Config-Regras-Automacoes.html` (bloco "Automações" com os três interruptores, um desligado; membro com tudo desativado; desktop e 375px; foco no interruptor).
- Modificar: `docs/design/docs/SCREENS.md` (seção das Regras: o bloco novo, textos, ordem dos blocos).

Textos propostos (ajustáveis no design):
- Legenda: **Automações**. Descrição: "Ligadas por padrão. Desligar não desfaz o que já foi preenchido."
- "Deploy marca o ambiente livre como em uso"
- "Preencher o ticket pela branch do deploy" · dica: "Só em ambiente que não está livre e ainda sem ticket."
- "Dev acompanha o responsável do ticket" · dica: "Desligado, o responsável aparece ao lado do Dev, com Restaurar."

- [x] **Passo 1:** ler `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`, `tokens.css`, `App-Config-Regras-Liberacao.html` e `-Liberacao-Desligada.html`.
- [x] **Passo 2:** atualizar spec e histórias.
- [x] **Passo 3:** desenhar a tela e atualizar `SCREENS.md`.
- [x] **Passo 4:** `pnpm lint` sem erro.
- [x] **Passo 5:** commit `docs(fase 2): automações ligáveis em Regras`.

### Tarefa 2: Contrato e regras puras (`packages/shared`)

**Arquivos:**
- Modificar: `packages/shared/src/settings.ts` (`rulesSchema` e `rulesResponseSchema` ganham os três booleanos, com mensagem "Informe se … está ligado(a).").
- Modificar: `packages/shared/src/dev-detected.ts` (`aplicarResponsavel(current, assignee, segue = true)`).
- Modificar: `packages/shared/src/ticket-from-deploy.ts` (nova `deployPreencheTicket(status: EnvStatus): boolean` → `status !== 'livre'`, ao lado de `ticketParaPreencher`).
- Testes: `packages/shared/src/__tests__/settings*.test.ts` (o que já cobre `rulesSchema`), `dev-detected.test.ts`, `ticket-from-deploy.test.ts`.

**Interfaces:**
```ts
export function aplicarResponsavel(current: DevState, assignee: string | null, segue?: boolean): DevApplication;
// segue = false: detectado acompanha; nome nunca muda; origem `tracker` vira `manual` quando o
// responsável difere do nome; sem `changes`.
export function deployPreencheTicket(status: EnvStatus): boolean;
```

- [x] **Passo 1: testes que falham:**
  - `rulesSchema` recusa a falta de cada booleano e aceita os três; `rulesResponseSchema` os exige.
  - `aplicarResponsavel(..., false)`: Dev manual vazio continua vazio e o detectado muda; Dev `tracker` "Alex" com responsável "Bia" fica "Alex", origem `manual`, detectado "Bia", sem mudanças; Dev `tracker` igual ao responsável fica `tracker`; `devDetectadoDiverge` passa a `true` no caso "Alex"/"Bia"; sem o terceiro argumento, todos os testes atuais passam iguais.
  - `deployPreencheTicket`: `false` para livre; `true` para uso, reservado, bloqueado.
- [x] **Passo 2:** `pnpm --filter @env/shared test` e ver falhar; **Passo 3:** implementar; **Passo 4:** ver passar.
- [x] **Passo 5:** commit `feat(shared): opções das automações nas regras`.

### Tarefa 3: Banco e API das regras

**Arquivos:**
- Modificar: `apps/api/prisma/schema.prisma` (três colunas no `Project`, com comentário) e criar a migração (`pnpm --filter @env/api exec prisma migrate dev --name automacoes-do-projeto`, conferindo o SQL: `ADD COLUMN ... BOOLEAN NOT NULL DEFAULT true`).
- Modificar: `apps/api/src/rules/rules.service.ts` (`RESPONSE_FIELDS`, `get`, `update`).
- Teste: `apps/api/test/rules.int-spec.ts`.

- [x] **Passo 1: testes que falham:** GET devolve os três `true` para projeto novo; admin grava cada um desligado, a versão sobe e o GET devolve o gravado; membro recebe 403 no PUT; versão velha recebe 409; corpo sem os campos recebe 400; gravar num projeto não muda outro.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** ver passar.
- [x] **Passo 5:** commit `feat(api): automações do projeto nas regras`.

### Tarefa 4: Deploy respeita as opções

**Arquivos:**
- Modificar: `apps/api/src/pipeline-notice/observation-applier.ts`: ler `autoMarkInUse`, `autoFillTicket` (e o que `fillTickets` já lê do projeto) uma vez; `markInUse` sai cedo com a opção desligada; `fillTickets` sai cedo com a opção desligada e, ligada, só preenche onde `deployPreencheTicket(status)` (status exibido: `usage` lido de novo na transação + `heldEnvironmentIds`). Atualizar o comentário do topo.
- Teste: `apps/api/test/pipeline-notice.int-spec.ts` (ou `deploy-reader.int-spec.ts`, onde já estão os casos de status automático e ticket pela branch; seguir o arquivo que os cobre hoje).

- [x] **Passo 1: testes que falham:**
  - `autoMarkInUse` desligado: deploy em ambiente livre muda branch e data, o ambiente continua livre, sem mudança de uso no evento.
  - `autoFillTicket` desligado: deploy em ambiente em uso sem ticket muda a branch e não preenche o ticket; `ticketsTriedAt` não é zerado.
  - Ligado: deploy antigo (anterior a `usageSince`) em ambiente livre não preenche o ticket; deploy em ambiente reservado continua sem preencher (25); deploy em livre com `autoMarkInUse` ligado passa a "em uso" e preenche, como hoje.
  - `autoMarkInUse` desligado e `autoFillTicket` ligado: ambiente livre não recebe ticket.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** rodar os testes de integração da API que tocam deploy e ticket e ver passar.
- [x] **Passo 5:** commit `feat(api): deploy respeita as automações do projeto`.

### Tarefa 5: Consulta dos tickets respeita o Dev

**Arquivos:**
- Modificar: `apps/api/src/tickets/ticket-sync.service.ts` (ler `autoFollowAssignee` do projeto, já travado em `save`; passar para `aplicarResponsavel`; a gravação já cobre a troca de origem, pois grava `devOrigin` sempre).
- Teste: `apps/api/test/ticket-sync.int-spec.ts` e, para o "Restaurar", o teste de integração que já o cobre (`environment-edit` ou `tickets`, onde estiver).

- [x] **Passo 1: testes que falham:** com a opção desligada, ambiente com Dev vazio e ticket com responsável fica sem Dev e com o detectado gravado, sem evento; Dev "tarefas" com responsável novo fica com o nome, vira manual, detectado novo, sem evento; "Restaurar" depois põe o responsável com origem "tarefas" e grava o evento; título e status do ticket continuam sendo atualizados; ligada, nada muda.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** ver passar.
- [x] **Passo 5:** commit `feat(api): Dev só segue o ticket com a automação ligada`.

### Tarefa 6: Bloco "Automações" em Regras

**Arquivos:**
- Criar: `apps/web/src/features/settings/AutomationRulesFields.tsx` (o `fieldset` com legenda, descrição e os três `Switch`, no molde de `ReleaseRulesFields`).
- Modificar: `apps/web/src/features/settings/RulesPanel.tsx` (valores padrão do formulário, envio, posição do bloco antes de "Liberação automática").
- Teste: `apps/web/src/features/settings/__tests__/RulesPanel.test.tsx` (ou um `RulesAutomations.test.tsx` novo, como o `RulesRelease.test.tsx`).

- [x] **Passo 1: testes que falham:** os três interruptores aparecem ligados com os rótulos e dicas; desligar um marca o formulário como alterado e "Salvar" envia os três no `PUT /projects/atlas/rules`; membro vê os três desativados; sair com alteração não salva pergunta "Descartar alterações?"; só com teclado (Tab e Espaço).
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** `vitest run` do pacote web.
- [x] **Passo 5:** commit `feat(web): automações ligáveis em Regras`.

### Tarefa 7: Ponta a ponta

**Arquivos:** `e2e/settings.spec.ts` e `e2e/deploy-apply.spec.ts`.

- [x] **Passo 1:** `settings.spec.ts`: admin desliga "Deploy marca o ambiente livre como em uso", salva, recarrega e continua desligado. `deploy-apply.spec.ts`: com a opção desligada, um aviso do pipeline num ambiente livre muda a branch no drawer e o status continua "livre".
- [x] **Passo 2:** `pnpm gates --all e2e/settings.spec.ts e2e/deploy-apply.spec.ts e2e/ticket-from-deploy.spec.ts` (migração e `packages/shared` mudaram).
- [x] **Passo 3:** commit `test(e2e): automações do projeto`.

### Tarefa 8: Conferência, revisão e entrega

- [x] **Passo 1:** usar o app no navegador (Playwright), desktop e 375px, só com teclado: desligar e religar cada opção, clique duplo em Salvar, recarregar no meio, membro vendo a página, conflito de versão com outra aba. Screenshots em `test-results/homologacao/`.
- [x] **Passo 2:** chamar o `revisor` com esta história e o diff; dar destino a cada sugestão.
- [x] **Passo 3:** marcar `**Estado:** concluída` aqui e nos READMEs; push, PR `feat(fase 2): liga/desliga das automações por projeto`, CI verde, comentário de pareceres, merge com squash.

## Entregue (2026-12-26)

Diferenças do plano: a tela é uma seção própria (`AutomationSection.tsx`, por causa da 29), e não um `fieldset` no formulário único; "Preencher o ticket pela branch" vale também no "Usar" e no vencimento de reserva; no "Usar" com o Dev desligado o responsável só fica como detectado.

Como o ticket pela branch passou a exigir ambiente que não está livre, testes antigos de API e de ponta a ponta que esperavam ticket num ambiente livre passaram a partir de um ambiente em uso.

**Revisão (aprovada, sem bloqueante nem importante) e destino de cada sugestão:**
- Corrigido no PR: a frase do `SCREENS.md` ("a consulta nunca muda o nome"); a spec diz que "deploy marca em uso" não vale no fim de uma reserva; comentário longo em `RulesPanel.tsx`.
- Registrado em [`pendencias.md`](../pendencias.md): religar "Dev acompanha" não preenche o Dev que ficou vazio; o aviso sem `deployedAt` no mesmo minuto da liberação.
- Não entrou: a busca na hora no vencimento (pendência da chore 08).

## Fora desta história

- Janela do "mesmo deploy" como opção; lista de branches que não marcam "em uso".
- Opções por ambiente.
- O que a 21 e a 25 fazem na passagem de reservado para "em uso": elas respeitam as opções (nota na tarefa 1), mas a implementação é delas.
