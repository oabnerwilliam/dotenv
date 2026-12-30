# Arq 06 — `projects`, `history` e `tickets` no padrão

**Estado:** a planejar · **Branch:** `chore/arq-06-projects-history-tickets` · **Depende de:** arq 05 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `features/projects`, `features/history` e `features/tickets` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- `ProjectScope.tsx` junta contexto, hook (`useProject`, usado em muitos lugares e em `vi.mock`) e provider.
- `eventText.tsx` devolve JSX: vira componentes.
