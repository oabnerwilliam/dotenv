# Arq 09 — `components` e `lib` no padrão; lint no web inteiro

**Estado:** a planejar · **Branch:** `chore/arq-09-components-lib` · **Depende de:** arq 08 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `components/`, `lib/` e `main.tsx` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- `lib/` só passa para arrow functions.
- Ao fim, `func-style` vale para todo o `apps/web/src` (fora `__tests__/` e `src/test/`) e a lista de pastas do lint some.
