# Arquitetura — o web num padrão só

Spec (aprovada em 2026-12-30): [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md)

Refatoração de todo o `apps/web/src` para o padrão escolhido pelo usuário, sem mudar o produto. As histórias são **sequenciais**: a 01 é o piloto, e o usuário a revisa antes da 02. Enquanto o PR de uma área estiver aberto, não há outro trabalho nela.

Numeração própria (`NN-slug.md`). Branch `chore/arq-NN-slug` e PR `chore(arq): …`.

| Ordem | História | Estado |
|---|---|---|
| 1 | [01 Padrão e piloto no board](01-padrao-e-board.md) | a implementar |
| 2 | [02 `environment` e `actions` no padrão](02-environment-actions.md) | a planejar |
| 3 | [03 `settings` no padrão](03-settings.md) | a planejar |
| 4 | [04 `pipeline-notice` e `connections` no padrão](04-pipeline-notice-connections.md) | a planejar |
| 5 | [05 `members`, `join` e `team` no padrão](05-members-join-team.md) | a planejar |
| 6 | [06 `projects`, `history` e `tickets` no padrão](06-projects-history-tickets.md) | a planejar |
| 7 | [07 `landing` e `pages` no padrão](07-landing-pages.md) | a planejar |
| 8 | [08 `app` no padrão](08-app.md) | a planejar |
| 9 | [09 `components` e `lib` no padrão; lint no web inteiro](09-components-lib.md) | a planejar |
