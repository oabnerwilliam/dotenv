# Arq 03 — `settings` no padrão

**Estado:** a planejar · **Branch:** `chore/arq-03-settings` · **Depende de:** arq 02 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `features/settings` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- `RulesPanel.tsx` tem subcomponente e controle de vez de envio (`takeTurn`): vai para o hook.
- Onboarding 01 e a chore 21 mexem nestas telas: ver a ordem na fila.
