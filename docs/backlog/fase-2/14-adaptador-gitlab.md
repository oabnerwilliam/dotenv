# 14 — Adaptador GitLab

**Estado:** a planejar · **Branch:** `feat/f2-14-adaptador-gitlab` · **Depende de:** 06, 07 · **Spec:** fase 2, §5.1 e §9 · **Tela:** sem mudança prevista

Direcionamento. O plano é escrito quando chegar a vez da história.

Adaptador de código do GitLab, na mesma porta do GitHub: conexão, lista de repositórios, ambientes e deploys, e (depois da 12) estado do merge request.

## Direção

- Tudo da marca em `apps/api/src/adapters/gitlab/`; rodar a varredura de neutralidade (`neutralidade.test.ts`) e registrar na história o que vazou para o núcleo, se algo vazou.
- Atenção da spec: ambientes com nomes livres, grupos e subgrupos; o formato do `externalId` do repositório é do adaptador.
- Chamadas só pelo `safeFetch`; token só pela cifra de `connections/crypto.ts`.
