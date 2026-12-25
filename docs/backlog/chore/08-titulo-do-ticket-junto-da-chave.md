# Chore 08 — Título e status do ticket chegam junto da chave

**Estado:** concluída (2026-12-25, [PR #157](https://github.com/oabnerwilliam/dotenv/pull/157)) · **Branch:** `fix/f2-titulo-ticket-junto-da-chave` (leva junto a [09](09-ticketsync-reset-no-meio.md)) · **Depende de:** 11, 19, 21 · **Spec:** fase 2, ticket do gerenciador · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-10

## O problema

Num deploy que preenche o ticket pela branch (história 19), a tela mostra primeiro só a **chave**; o **título** e o **status** aparecem depois, com atraso. Em um caso, só depois de recarregar a página (F5). Desde a história 21, o botão "Usar" preenche o ticket do mesmo jeito e tem o mesmo atraso.

## Causa (lida no código, ainda não reproduzida)

- `fillTickets` (`observation-applier.ts`) e `use()` (`environments.service.ts`) gravam só a chave, extraída da branch. Título e status vêm de outra chamada, à plataforma de tarefas.
- Para essa chamada não esperar o intervalo normal (`TRACKER_SYNC_INTERVAL_SECONDS`, 300 s), os dois zeram `ticketsTriedAt` do projeto. O agendador (`TICK_MS` = 30 s) pega o projeto na próxima volta.
- A tela busca o board a cada 30 s (`useBoard.ts`).
- Soma: até uns 60 s mesmo quando tudo funciona, e até 5 min na corrida da [09](09-ticketsync-reset-no-meio.md).

## Decisões (usuário, 2026-12-23)

1. **Deploys** (aviso do pipeline e leitura do código): a busca começa logo depois de gravar a chave, **em segundo plano**. A resposta do aviso não espera a plataforma de tarefas.
2. **Botão "Usar":** espera a busca por **até 3 s**, para o ambiente voltar com chave, título e status. Estourou o prazo, responde só com a chave; a busca continua e o título chega na atualização seguinte.
3. **Um PR só** com a 09.

## Desenho

**Busca imediata (`TicketSyncService.readFilled(teamId, projectId, environmentIds)`)**

- Lê **só os ambientes que acabaram de ganhar chave**, não o projeto inteiro: poucas chamadas, e o limite de 3 s vale também em projeto com muitos tickets.
- Reaproveita o adaptador, o prazo (`readTimeoutMs`) e o `save` (trava do projeto, versão, evento "Editado" com origem Tarefas, Dev pelo responsável).
- **Não** usa a reserva do projeto nem grava `ticketsTriedAt`: o valor segue nulo, e a volta seguinte do agendador faz a leitura completa de sempre. Essa é a rede de segurança se a busca falhar.
- Sem regra de liberação: ticket recém-preenchido não tem status anterior, então ela nunca dispararia.
- Nunca lança. O log traz só ids e o nome do erro.
- `TRACKER_SYNC_INTERVAL_SECONDS=0` desliga também a busca imediata (nenhuma consulta automática).

**Quem chama, sempre depois do `commit` da transação**

- `ObservationApplier.apply` passa a devolver os ids dos ambientes que ganharam chave ligada ao gerenciador.
- `IngestService` e `DeployReaderService` disparam `readFilled` sem esperar.
- `EnvironmentsService.use()` espera `readFilled` por até `useWaitMs` (3 000 ms) e relê o ambiente antes de responder.

## Como fica cada decisão antiga do rascunho

- Prazo da consulta: 3 s só no "Usar"; em segundo plano vale o prazo normal.
- Tela: sem mudança. Depois de um deploy, o título aparece junto da chave ou em até 30 s.
- Histórico: título e status continuam no evento próprio "Editado" (Tarefas), como na consulta periódica.
- Conexão que a API não sabe ler: segue o comportamento atual (não há título automático), sem aviso novo na tela.

## Em aberto

Nada. A pergunta que estava aqui (o ticket preenchido pelo "Usar" não aparecia no Histórico) já estava resolvida no código: desde o [PR #145](https://github.com/oabnerwilliam/dotenv/pull/145) o evento `used` leva a chave, e o Histórico a mostra.

## Decidido na implementação (2026-12-25)

- **Releitura do "Usar":** se ela falhar (ambiente arquivado enquanto a busca corria), a resposta é a do ambiente como o "Usar" gravou, sem erro.
- **Vencimento de reserva:** o ticket que o vencimento preenche (história 25) não ganha a busca na hora. Registrado em [`pendencias.md`](../pendencias.md); a correção da 09 garante a leitura na volta seguinte do agendador.

## Plano de implementação

Cada etapa em TDD (teste falhando, implementação mínima, teste passando) e um commit.

1. **09 — não perder o pedido de nova leitura** (ver a [09](09-ticketsync-reset-no-meio.md)).
   Commit: `fix(fase 2): consulta de tickets não apaga o pedido de nova leitura`.
2. **Busca imediata no serviço** — `ticket-sync.service.ts`: extrair a leitura das chaves para um método usado pelos dois caminhos; criar `readFilled`; `save` aceita limitar aos ambientes pedidos. Exportar o serviço em `tickets.module.ts`.
   Testes em `apps/api/test/ticket-sync.int-spec.ts`: grava título, status e Dev só dos ambientes pedidos; não toca em `ticketsTriedAt`; plataforma com erro não lança e deixa a chave.
3. **Deploys** — `observation-applier.ts` devolve os ids; `ingest.service.ts` e `deploy-reader.service.ts` disparam a busca; `observations`/`pipeline-notice`/`deploy-reader` importam `TicketsModule`.
   Testes: o aviso responde 202 sem esperar uma plataforma presa; depois, título e status gravados sem o agendador; leitura de deploys faz o mesmo; atualizar o teste "ticket vindo de um deploy…", que hoje espera o título só na rodada seguinte.
4. **"Usar"** — `environments.service.ts`: esperar até 3 s e reler.
   Testes: resposta já com título e status; plataforma lenta responde só com a chave e grava depois; plataforma fora do ar não impede o "Usar".
5. `pnpm gates` (com os specs e2e de ambiente e aviso), conferência do "Usar" no navegador, revisor, PR `fix(fase 2): título e status do ticket chegam junto da chave`, backlog atualizado no próprio PR.

## Critérios de aceite

- [x] Depois de um deploy que preenche o ticket, título e status são buscados na hora, sem esperar o agendador.
- [x] O aviso do pipeline não espera a plataforma de tarefas.
- [x] O "Usar" devolve o ambiente com título e status quando a plataforma responde em até 3 s.
- [x] Falha ou lentidão da plataforma não impede gravar a chave, o aviso nem o "Usar".
- [x] Testes de integração cobrem o caso feliz, o lento e o com erro.
- [x] Portões verdes e parecer do revisor.
