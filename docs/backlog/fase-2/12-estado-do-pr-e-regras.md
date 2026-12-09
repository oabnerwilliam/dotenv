# 12 — Estado do PR/MR e Regras

**Estado:** a planejar · **Branch:** `feat/f2-12-estado-do-pr-e-regras` · **Depende de:** 10, 11, 19 · **Spec:** fase 2, §8 (status automático, status do ticket, liberação automática) · **Tela:** nova (Regras com chips de status)

Direcionamento. O plano é escrito quando chegar a vez da história.

Como admin, quero regras que atualizem e liberem ambientes sozinhas, para o board refletir o que a plataforma já sabe.

## Direção

- `getPullRequest` na porta de código (adaptador GitHub primeiro).
- **Status automático:** deploy observado num ambiente livre passa a "em uso"; reservado e bloqueado só atualizam branches e datas; "em uso" manual permanece.
- **Status que disparam a liberação:** o admin escolhe, em chips, os nomes exatos de status da plataforma (listados pelo adaptador); status renomeado ou removido vira aviso e não dispara.
- **Liberação automática:** desligada por padrão, por projeto; só atinge "em uso"; sempre com evento (origem `pipeline` ou `tracker`); dúvida ou divergência não libera.
- Tela Regras com chips de status.

## A ver no planejamento

- Pendências ligadas: a liberação automática precisa do ticket do ambiente (19) e deve respeitar a regra "em uso exige Dev" (21).
- Regras para os tipos de ambiente (interno, externo, base) seguem em "Precisam de decisão" na `pendencias.md`.
