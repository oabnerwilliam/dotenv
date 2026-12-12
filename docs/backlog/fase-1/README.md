# Fase 1 — fundação do gerenciador de ambientes

Spec: [2026-11-25-env-fase1-design.md](../../superpowers/specs/2026-11-25-env-fase1-design.md). Roteiro: [2026-11-25-env-fase1.md](../../superpowers/plans/2026-11-25-env-fase1.md). Convenções e contratos: [2026-11-26-env-fase1-convencoes.md](../../superpowers/plans/2026-11-26-env-fase1-convencoes.md).

**A fase 1 está concluída** (dada por concluída em 2026-12-09). Das 21 histórias, 20 foram entregues e a 12 (Publicação) foi substituída pela hospedagem em VPS com Docker. Esta pasta fica como histórico e consulta; o trabalho novo está em [../fase-2/](../fase-2/) e [../navegacao/](../navegacao/).

Cada história é um `NN-slug.md`, com seu plano de implementação. Branches e PRs seguiram o padrão da época (`feat/NN-slug`, sem a fase no nome; a fase só passou a entrar no nome desde a fase 2). As convenções de código continuam valendo nas fases seguintes.

## Histórias

### Entrega principal (01 a 11)

| História | Estado |
|---|---|
| [01 Fundação do monorepo](01-fundacao-monorepo.md) | concluída |
| [02 Base visual](02-base-visual.md) | concluída |
| [03 Login e equipe](03-login-e-equipe.md) | concluída |
| [04 Membros e convites](04-membros-e-convites.md) | concluída |
| [05 Projetos e navegação](05-projetos-e-navegacao.md) | concluída |
| [06 Configurações do projeto](06-configuracoes-do-projeto.md) | concluída |
| [07 Board e drawer](07-board-e-drawer.md) | concluída |
| [08 Editar ambiente](08-editar-ambiente.md) | concluída |
| [09 Reservar e liberar](09-reservar-e-liberar.md) | concluída |
| [10 Bloquear e desbloquear](10-bloquear-e-desbloquear.md) | concluída |
| [11 Histórico](11-historico.md) | concluída |

A 04 foi feita depois da 05, porque depende do menu de equipe criado nela.

### Publicação (12)

| História | Estado |
|---|---|
| [12 Publicação](12-publicacao.md) | substituída |

Não será feita como está escrita: virou a hospedagem em VPS com Docker ([spec da infra](../../superpowers/specs/2026-12-01-infra-vps-design.md)), a [fase 3](../fase-3/README.md), prevista para depois da fase 2. O texto da história fica só para consulta.

### Ajustes e pendências (13 a 21)

Histórias que nasceram das sugestões das revisões dos PRs, de limites conhecidos e da revisão das pendências de 2026-12-01.

| História | Estado |
|---|---|
| [13 Ajustes nos componentes](13-ajustes-componentes.md) | concluída |
| [14 Erros e estados](14-erros-e-estados.md) | concluída |
| [15 Religar membro pelo e-mail](15-religar-membro.md) | concluída |
| [16 Troca de e-mail no Google](16-troca-de-email.md) | concluída |
| [17 Troca rápida de conta](17-troca-de-conta.md) | concluída |
| [18 Correções das pendências](18-correcoes-das-pendencias.md) | concluída |
| [19 Aviso de conflito nas Configurações](19-conflito-nas-configuracoes.md) | concluída |
| [20 Avisos de falha e sem rede](20-avisos-de-falha-e-sem-rede.md) | concluída |
| [21 Limites da troca de conta](21-limites-da-troca-de-conta.md) | concluída |

A 17 e a 21 têm também a spec da [troca de conta](../../superpowers/specs/2026-11-29-troca-de-conta-design.md), que é a fonte do comportamento.
