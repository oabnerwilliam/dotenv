# Fix 09 — A consulta de tickets não apaga o pedido de nova leitura

**Estado:** a implementar · **Branch:** `fix/f2-ticketsync-reset-no-meio` · **Depende de:** 11, 19 · **Spec:** fase 2, ticket do gerenciador · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-10 · **Irmã de:** [chore 08](08-titulo-do-ticket-junto-da-chave.md)

## O problema

Depois de um deploy que preenche o ticket pela branch, a tela mostra a chave e o título e o status só chegam depois. Num caso, só depois de recarregar a página.

## Causa (lida no código, ainda não reproduzida)

- `fillTickets` (`observation-applier.ts`) grava a chave e zera `ticketsTriedAt` do projeto, para o agendador ler o projeto na próxima volta (30 s) sem esperar o intervalo de `TRACKER_SYNC_INTERVAL_SECONDS` (padrão 300 s).
- Se uma consulta do projeto já estava em andamento, ao terminar ela grava `ticketsTriedAt = agora` (`readOne`, `ticket-sync.service.ts`). Isso apaga o "zerado".
- Essa consulta tinha lido as chaves **antes** do deploy: o ticket novo não estava nela. O projeto passa a esperar o intervalo cheio (até 5 min).

## Decisão (usuário, 2026-12-10)

Corrigir só a corrida, sem coluna nova nem migração. A consulta imediata do ticket novo é a [história 08](08-titulo-do-ticket-junto-da-chave.md).

## O que muda

- `read` devolve, junto do motivo da falha, se **entrou ticket novo no meio da consulta**: no `save`, dentro da trava do projeto, algum ambiente tem chave que não estava na lista consultada (`keys`).
- `readOne` grava `ticketsTriedAt: null` nesse caso, em vez de `now`. A reserva do projeto (`ticketsClaimUntil`) é liberada do mesmo jeito. Na volta seguinte do agendador o projeto é lido de novo, com a chave nova.
- Chave que a plataforma recusou (falha ou 404) **não** conta como "entrou no meio": ela estava em `keys`. Sem isso, uma plataforma que falha seria consultada em laço a cada 30 s.

## Por que não vira laço

- "Entrou no meio" só vale para chave ausente de `keys`. Na leitura seguinte ela já estará em `keys`.
- Falha continua gravando `now` e respeita o intervalo normal.

## Testes (TDD)

Integração da API, em `apps/api/test/ticket-sync.int-spec.ts`:

- Um ambiente ganha a chave enquanto a consulta do projeto está em andamento: ao terminar, `ticketsTriedAt` fica nulo e o projeto é devido na rodada seguinte; a rodada seguinte grava título e status.
- Sem chave nova no meio: `ticketsTriedAt` recebe `now` como hoje.
- Chave que a plataforma recusou: `ticketsTriedAt` recebe `now`, sem laço.

## Limite conhecido

O atraso que sobra é o do agendador (até 30 s) mais o da tela (até 30 s). Quem o elimina é a [história 08](08-titulo-do-ticket-junto-da-chave.md).

## Critérios de aceite

- [ ] Ticket que entra durante uma consulta é lido na rodada seguinte do agendador, sem esperar o intervalo cheio.
- [ ] Falha da plataforma continua respeitando o intervalo.
- [ ] Portões verdes e parecer do revisor.

## Plano de implementação

1. Testes de integração falhando em `apps/api/test/ticket-sync.int-spec.ts`.
2. `read` e `save` devolvem se entrou chave nova; `readOne` grava `null` ou `now`; testes passando.
3. `pnpm gates`, revisor, PR `fix(fase 2): consulta de tickets não apaga o pedido de nova leitura`.
