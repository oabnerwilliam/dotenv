# Chore 05 — `safeFetch` cancelável e reserva pela hora do banco

**Estado:** concluída · **Branch:** `chore/05-safefetch-e-reserva` · **Depende de:** fase 2, história 07 · **Tela:** nenhuma

Fecha três pendências de `pendencias.md` (revisão de 2026-12-08): o teste instável do `safeFetch`, o tempo limite da leitura que não cancelava a chamada, e a reserva do serviço que dependia do relógio de cada instância.

## Decisões

- O cancelamento sai como `SafeFetchError('timeout')`: hoje só o prazo da leitura cancela (YAGNI, sem código novo).
- A reserva e a conferência usam `now()` do banco, com `date_trunc('milliseconds', ...)` para a liberação por igualdade achar a mesma reserva. `readable(now)` continua com o relógio da instância: só escolhe candidatos.

## Plano de implementação

### Tarefa 1 — `safeFetch` [back]
- [x] `createSafeFetch({ now })`: o prazo total usa um relógio trocável; o teste do prazo deixa de depender do tempo real.
- [x] `SafeRequest.signal` e `TransportTarget.signal`: o transporte destrói a requisição ao cancelar; `safeFetch` não tenta o próximo IP com o sinal cancelado.
- [x] `CodeProvider.listDeployments(..., signal?)` e o adaptador do GitHub repassam o sinal.
- [x] `deploy-reader/with-deadline.ts` (com teste): o prazo de 90 s cancela o sinal e rejeita.

### Tarefa 2 — Reserva pela hora do banco [back]
- [x] `readOne` reserva com `UPDATE ... RETURNING` (`now()` do banco).
- [x] `deploy-reader.int-spec.ts`: a reserva expira gravando datas, não avançando o relógio falso.

### Tarefa 3 — Fechar
- [x] Retirar as pendências de `pendencias.md`.
- [ ] `pnpm gates --all`, revisor, PR com pareceres, CI verde, merge com squash; marcar `**Estado:** concluída`.
