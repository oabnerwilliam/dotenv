# Fix 09 — A consulta de tickets não apaga o pedido de nova leitura

**Estado:** concluída (2026-12-25, [PR #157](https://github.com/oabnerwilliam/dotenv/pull/157)) · **Branch:** `fix/f2-titulo-ticket-junto-da-chave` (no PR da [08](08-titulo-do-ticket-junto-da-chave.md)) · **Depende de:** 11, 19 · **Spec:** fase 2, ticket do gerenciador · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-10 · **Irmã de:** [chore 08](08-titulo-do-ticket-junto-da-chave.md)

## O problema

Depois de um deploy que preenche o ticket pela branch, a tela mostra a chave e o título e o status só chegam depois. Num caso, só depois de recarregar a página.

## Causa (lida no código, ainda não reproduzida)

- `fillTickets` (`observation-applier.ts`) grava a chave e zera `ticketsTriedAt` do projeto, para o agendador ler o projeto na próxima volta (30 s) sem esperar o intervalo de `TRACKER_SYNC_INTERVAL_SECONDS` (padrão 300 s).
- Se uma consulta do projeto já estava em andamento, ao terminar ela grava `ticketsTriedAt = agora` (`readOne`, `ticket-sync.service.ts`). Isso apaga o "zerado".
- Essa consulta tinha lido as chaves **antes** do deploy: o ticket novo não estava nela. O projeto passa a esperar o intervalo cheio (até 5 min).

## Decisão (usuário, 2026-12-10)

Corrigir só a corrida, sem coluna nova nem migração. A consulta imediata do ticket novo é a [história 08](08-titulo-do-ticket-junto-da-chave.md).

## O que muda

- No `save`, dentro da trava do projeto, a consulta vê se **entrou ticket novo no meio**: algum ambiente tem chave que não estava na lista consultada (`keys`).
- A tentativa passa a ser gravada **na mesma transação, ainda com a trava** (revisto no planejamento de 2026-12-23): `ticketsTriedAt: null` se entrou chave nova, `now` se não, mais o erro e a liberação da reserva. Gravando depois, como hoje, um deploy entre o `save` e a gravação ainda teria o pedido apagado.
- O `updateMany` de `readOne` continua para os caminhos que não chegam ao `save` (falha ao abrir a conexão, nenhuma chave); depois de um `save` ele não acha mais a reserva e não faz nada.
- Chave que a plataforma recusou (falha ou 404) **não** conta como "entrou no meio": ela estava em `keys`. Sem isso, uma plataforma que falha seria consultada em laço a cada 30 s.
- Vale para os três lugares que preenchem ticket: aviso do pipeline, leitura do código e "Usar".

## Por que não vira laço

- "Entrou no meio" só vale para chave ausente de `keys`. Na leitura seguinte ela já estará em `keys`.
- Falha continua gravando `now` e respeita o intervalo normal.

## Testes (TDD)

Integração da API, em `apps/api/test/ticket-sync.int-spec.ts`:

- Um ambiente ganha a chave enquanto a consulta do projeto está em andamento: ao terminar, `ticketsTriedAt` fica nulo e o projeto é devido na rodada seguinte; a rodada seguinte grava título e status.
- Sem chave nova no meio: `ticketsTriedAt` recebe `now` como hoje.
- Chave que a plataforma recusou: `ticketsTriedAt` recebe `now`, sem laço.

## Limite conhecido

O atraso que sobra é o do agendador (até 30 s) mais o da tela (até 30 s). Quem o reduz é a [história 08](08-titulo-do-ticket-junto-da-chave.md).

A mesma corrida existe na troca da conexão de tarefas (`project-connections.service.ts` zera `ticketsTriedAt`): uma consulta em andamento grava `now` por cima, e a conexão nova espera o intervalo. Fica fora deste PR e está em [`pendencias.md`](../pendencias.md).

## Critérios de aceite

- [x] Ticket que entra durante uma consulta é lido na rodada seguinte do agendador, sem esperar o intervalo cheio.
- [x] Falha da plataforma continua respeitando o intervalo.
- [x] Portões verdes e parecer do revisor.

## Plano de implementação

1. Testes de integração falhando em `apps/api/test/ticket-sync.int-spec.ts`.
2. `save` recebe a reserva, as chaves consultadas e o motivo da falha, e grava a tentativa com a trava; testes passando.
3. Entra no mesmo PR da [08](08-titulo-do-ticket-junto-da-chave.md), como primeiro commit (decisão de 2026-12-23).
