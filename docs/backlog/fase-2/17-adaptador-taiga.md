# 17 — Adaptador Taiga

**Estado:** a planejar · **Branch:** `feat/f2-17-adaptador-taiga` · **Depende de:** 08 · **Spec:** fase 2, §5.1 e §9 · **Tela:** sem mudança prevista

Direcionamento. O plano é escrito quando chegar a vez da história.

Adaptador de tarefas do Taiga, na mesma porta do Jira: busca, leitura do ticket, responsável (para o Dev da história 20) e lista de status.

## Direção

- Tudo da marca em `apps/api/src/adapters/taiga/`; rodar a varredura de neutralidade e registrar o que vazou para o núcleo.
- Status com o nome exato da plataforma (ex.: `Ready for test`); status por projeto.
- Regex padrão do ticket do Taiga (spec §6).
- Chamadas só pelo `safeFetch`; token só pela cifra.
