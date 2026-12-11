# 12 — Estado do PR/MR e Regras

**Estado:** concluída · **Branch:** `feat/f2-12-estado-do-pr-e-regras` · **Depende de:** 10, 11, 19 · **Spec:** fase 2, §8 (status automático, status do ticket, liberação automática) · **Tela:** nova (Regras com chips de status)


Como admin, quero regras que atualizem e liberem ambientes sozinhas, para o board refletir o que a plataforma já sabe.

## Direção

- `getPullRequest` na porta de código (adaptador GitHub primeiro).
- **Status automático:** deploy observado num ambiente livre passa a "em uso" (desde a [chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md), só o de branch fora da base); reservado e bloqueado só atualizam branches e datas; "em uso" manual permanece.
- **Status que disparam a liberação:** o admin escolhe, em chips, os nomes exatos de status da plataforma (listados pelo adaptador); status renomeado ou removido vira aviso e não dispara.
- **Liberação automática:** desligada por padrão, por projeto; só atinge "em uso"; sempre com evento (origem `pipeline` ou `tracker`); dúvida ou divergência não libera.
- Tela Regras com chips de status.

## A ver no planejamento

- Pendências ligadas: a liberação automática precisa do ticket do ambiente (19) e deve respeitar a regra "em uso exige Dev" (21).
- Regras para os tipos de ambiente (interno, externo, base) seguem em "Precisam de decisão" na `pendencias.md`.

## Decisões (2026-12-09)

- **PR do ambiente:** pelo nome da branch de cada serviço. Para cada serviço do ambiente em branch que não é a base e que tem repositório, `getPullRequest(repositório, branch)` devolve o PR mais recente cuja origem é essa branch. Libera só se **todos** esses serviços têm PR mesclado na base do serviço, e há pelo menos um. Sem PR, PR aberto ou fechado sem mesclar, branch sem repositório, falha da plataforma: **não libera**.
- **Lista de status:** campo novo nas Regras, "chave do projeto no gerenciador" (`trackerProjectKey`); `listStatuses` usa essa chave.
- **Entrega:** um PR, tarefas pequenas.
- **Origem do evento da liberação por merge:** `code` (a spec cita `pipeline` ou `tracker`, mas o merge vem da plataforma de código). Avisar o usuário.

## Plano

1. **Contrato (`packages/shared`)**: regras puras em `auto-rules.ts` e os campos novos de `rulesSchema`: `releaseOnStatus`, `releaseStatuses`, `releaseOnMerge`, `trackerProjectKey`. Resposta de `GET rules` ganha o aviso de status não encontrado.
2. **Banco**: migração com as colunas novas em `projects` (e `release_tried_at`/`release_claim_until` para a consulta de PRs). Sem tabela nova.
3. **Status automático** (`ObservationApplier`): deploy observado, **mais novo que `usageSince`**, num ambiente livre (nem reservado, nem bloqueado) passa a `in_use`, origem da fonte, mudança `usage` no evento do deploy. Antes de `usageSince` não vale: um deploy antigo relido não volta a marcar o ambiente depois de liberado.
4. **Liberação pelo status do ticket** (`TicketSyncService`): com a regra ligada, ambiente em uso (sem reserva nem bloqueio) cujo status novo do ticket está entre os escolhidos e existe na lista atual da plataforma é liberado, com evento `released` (origem `tracker`). Lista indisponível = não libera.
5. **Liberação pelo PR mesclado**: `getPullRequest` na porta e no adaptador GitHub; serviço e agendador próprios (`RELEASE_CHECK_INTERVAL_SECONDS`, reserva por projeto no banco, como as outras consultas).
6. **Tela Regras**: seção "Liberação automática" (chaves, chips de status, aviso de status não encontrado), com o HTML em `docs/design/screens/` antes do código.
7. **Conferir, revisar, entregar.**

## Depende de / avisos para outras histórias

- **21** (em uso exige Dev): o status automático de agora marca "em uso" sem Dev; a 21 deve ajustar.
- **22** (várias bases): o PR compara com `baseBranch` (única); a 22 passa para a lista.

## O que foi feito

- [x] Contrato em `packages/shared` (`auto-rules.ts`, campos novos de `rulesSchema`, `rulesStatusesSchema`).
- [x] Migração: colunas `release_*` e `tracker_project_key` em `projects`.
- [x] `getPullRequest` na porta de código e no adaptador GitHub (PR mais recente da branch, via `head=dono:branch`).
- [x] `GET rules/statuses` (lista da plataforma pela chave do projeto, com `notFound`).
- [x] Status automático no `ObservationApplier`: deploy novo, depois de o ambiente ficar livre, marca "em uso".
- [x] Liberação pelo status do ticket (`TicketSyncService`), com a lista atual da plataforma.
- [x] Liberação pelo PR mesclado (`MergeReleaseService`, agendador e `RELEASE_CHECK_INTERVAL_SECONDS`).
- [x] Tela Regras: seção "Liberação automática" e chips de status (`ChipCheckboxGroup`), com HTMLs em `docs/design/screens/App-Config-Regras-Liberacao*.html`.

## Regras fixadas no código (além do plano)

- **Status automático:** o deploy só vale se for **depois** de `usageSince` (o ambiente ficou livre); um deploy antigo relido não volta a marcar o que alguém liberou.
- **Status do ticket:** libera na **mudança** de um status anterior para um escolhido (não no primeiro preenchimento do ticket); a lista da plataforma é consultada a cada rodada (sem ela, nada é liberado).
- **PR:** só vale PR mesclado **depois** de o ambiente ficar em uso (`mergedAt > usageSince`), na base do serviço, em todos os serviços fora da base; serviço fora da base sem repositório = dúvida.
- **Origem do evento de liberação pelo PR é `code`** (o merge vem da plataforma de código); a spec §8 foi ajustada. Só admin altera as regras (decisão de 2026-12-10).
