# Onboarding — explicações nas telas, guia do admin e tour do membro

Spec (aprovada em 2026-12-23): [2026-12-23-onboarding-design.md](../../superpowers/specs/2026-12-23-onboarding-design.md).

Iniciativa que atravessa quase todas as telas. As histórias são **sequenciais**: a 02 reaproveita os textos e a ajuda da 01.

Numeração própria (`NN-slug.md`). Branch `feat/onb-NN-slug` e PR `feat(onb): …` (regra no `CLAUDE.md`, "Git e GitHub").

| Ordem | História | Estado |
|---|---|---|
| 1 | [01 Textos e dicas](01-textos-e-dicas.md) | a implementar |
| 2 | [02 Guia do admin e tour do membro](02-guia-e-tour.md) | a implementar |

## Relação com outras histórias

- **Fase 2, 29** (Regras em seções): vem antes da 01, que põe a ajuda nas seções novas.
- **Fase 2, 26** (liga/desliga das automações): se vier depois da 01, escreve o texto e a ajuda da própria seção.
- **Fase 2, 30** (editar no modal do ambiente): entregue antes da 02. O botão "Editar" saiu e os dados se editam no próprio modal; nenhum alvo do tour (colunas, card, "Reservar", Histórico) mudou. No planejamento da 02, ver se o texto do passo do card deve falar da edição.
