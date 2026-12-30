# Arq 02 — `environment` e `actions` no padrão

**Estado:** a planejar · **Branch:** `chore/arq-02-environment-actions` · **Depende de:** arq 01, com a revisão do piloto · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `features/environment` (inclui `inline/`) e `features/actions` no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- O `InlineField.tsx` (390 linhas) é o maior componente do web: ver como dividir o hook.
- Contextos em `inline/`: objeto em `utils/context.ts`, provider em `.tsx` e hook em `hooks/`.
- `'reservar' | 'liberar' | 'bloquear'` se repete no `EnvModal`: virar um tipo (`EnvAction`).
- O efeito de recusa do `EnvModal` depende de `onChanged` estável (arq 01).
