# 15 — Adaptador Azure DevOps (Repos e Boards)

**Estado:** a planejar · **Branch:** `feat/f2-15-adaptador-azure-devops` · **Depende de:** 06, 08 · **Spec:** fase 2, §5.1 e §9 · **Tela:** sem mudança prevista

Direcionamento. O plano é escrito quando chegar a vez da história.

Adaptadores de código (Repos) e de tarefas (Boards) do Azure DevOps.

## Direção

- Tudo da marca em `apps/api/src/adapters/azure-devops/`; rodar a varredura de neutralidade e registrar o que vazou para o núcleo.
- Atenção da spec: o repositório mora em *organização > projeto*; o endereço base e a referência do repositório precisam aguentar essas camadas sem o núcleo saber delas.
- Status do ticket com o nome exato da plataforma (ex.: `Resolved`), sem traduzir.
- Chamadas só pelo `safeFetch`; token só pela cifra.
