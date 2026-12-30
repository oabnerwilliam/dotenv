# Arq 08 — `app` no padrão

**Estado:** a planejar · **Branch:** `chore/arq-08-app` · **Depende de:** arq 07 · **Spec:** [2026-12-30-web-arquitetura-design.md](../../superpowers/specs/2026-12-30-web-arquitetura-design.md) · **Tela:** sem mudança · **Origem:** pedido do usuário em 2026-12-30

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**A história:** como quem mantém o web, quero `app/` (rotas, casca e menus) no padrão de arquitetura, para ler e mudar o código do mesmo jeito em toda parte.

## Direção (usuário, 2026-12-30)

- O padrão da spec, com os ajustes que a revisão do piloto pedir (ADR 0019).
- Sem mudança de comportamento; nos testes mudam só os imports.
- A pasta entra na lista do lint.

## A ver no planejamento

- O limite de erro de `PageChunk.tsx` continua classe.
- `app/layout/PageEnter.tsx` está fora do formato do Prettier na `main` (visto na arq 02): formatar os que a história mexer.
- `const` não sobe no arquivo: cuidar da ordem em `router.tsx`.
