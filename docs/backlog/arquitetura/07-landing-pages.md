# Arq 07 — `landing` e `pages` no padrão

**Estado:** a planejar · **Branch:** `chore/arq-07-landing-pages` · **Depende de:** arq 06 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `features/landing` e `pages` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- A `Vitrine` é exceção: só arrow functions.
- Há arquivos de `pages/public/` fora do formato do Prettier na `main` (visto na arq 02): formatar os que a história mexer.
- O teste de neutralidade abre exceção para `features/landing`: continua valendo com as subpastas.
