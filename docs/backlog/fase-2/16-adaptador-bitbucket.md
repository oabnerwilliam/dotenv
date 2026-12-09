# 16 — Adaptador Bitbucket

**Estado:** a planejar · **Branch:** `feat/f2-16-adaptador-bitbucket` · **Depende de:** 06, 07 · **Spec:** fase 2, §5.1 e §9 · **Tela:** sem mudança prevista

Direcionamento. O plano é escrito quando chegar a vez da história.

Adaptador de código do Bitbucket, na mesma porta do GitHub.

## Direção

- Tudo da marca em `apps/api/src/adapters/bitbucket/`; rodar a varredura de neutralidade e registrar o que vazou para o núcleo.
- Atenção da spec: o repositório mora em *workspace*; o `externalId` é definido pelo adaptador.
- Chamadas só pelo `safeFetch`; token só pela cifra.
