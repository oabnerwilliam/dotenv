# Fase 2 — integrações e neutralidade de plataforma

Spec: [2026-12-01-env-fase2-design.md](../../superpowers/specs/2026-12-01-env-fase2-design.md) (aprovada em 2026-12-01).

As histórias desta fase aparecem aqui como `NN-slug.md`, uma por vez, cada uma com seu plano. A numeração recomeça em 01 nesta pasta. As histórias da Fase 1 estão em [../fase-1/](../fase-1/) (a fase 1 está concluída; a 12, Publicação, foi substituída pela infra em VPS).

Roteiro: [2026-12-04-env-fase2.md](../../superpowers/plans/2026-12-04-env-fase2.md). As convenções da Fase 1 continuam valendo. Branch `feat/f2-NN-slug` e PR `feat(fase 2): …`.

As histórias sem plano têm só um **esqueleto de planejamento** (ver o [README do backlog](../README.md)); o plano é escrito quando chega a vez delas.

| História | Estado |
|---|---|
| 01 Neutralização | concluída |
| 02 Conexões | concluída |
| 03 Projeto e serviço usam as conexões | concluída |
| 04 Consistência de branches com base neutra | concluída |
| 05 Aviso do pipeline | concluída |
| 06 Adaptador GitHub (conexão e listas) | concluída |
| 07 Leitura de deploys do GitHub (consulta periódica) | concluída |
| 08 Adaptador Jira (tarefas) | concluída |
| 09 Importação | concluída |
| 10 Aplicar observações ao ambiente | concluída |
| 11 Ticket vindo do gerenciador | concluída |
| [12 Estado do PR/MR e Regras](12-estado-do-pr-e-regras.md) | concluída |
| [13 Sync na interface](13-sync-na-interface.md) | a planejar |
| [14 Adaptador GitLab](14-adaptador-gitlab.md) | a planejar |
| [15 Adaptador Azure DevOps](15-adaptador-azure-devops.md) | a planejar |
| [16 Adaptador Bitbucket](16-adaptador-bitbucket.md) | a planejar |
| [17 Adaptador Taiga](17-adaptador-taiga.md) | a planejar |
| 19 Ticket pela branch deployada (antes da 12) | concluída |
| [20 Dev pelo ticket e combobox de Dev e QA](20-dev-pelo-ticket.md) | concluída |
| [21 Botão "Usar" no modal do ambiente (com a regra "em uso exige Dev")](21-botao-usar.md) | concluída |
| [22 Várias branches base por serviço](22-varias-branches-base.md) | a planejar |
| [23 Ligar deploys guardados a ambientes e serviços novos](23-ligar-observacoes-guardadas.md) | a implementar |
| [24 Leituras das conexões (código e tarefas, em abas)](24-leituras-das-conexoes.md) | concluída |
| [25 Deploy em ambiente reservado vira aviso](25-deploy-em-ambiente-reservado.md) | concluída |
| [26 Liga/desliga das automações por projeto](26-liga-desliga-das-automacoes.md) | concluída |
| [27 Identidade do membro nas plataformas e "atribuir a mim"](27-identidade-e-atribuir-a-mim.md) | a planejar |
| [28 "Atualizar o board" roda as leituras e a regra do merge](28-atualizar-board-roda-leituras.md) | concluída |
| [29 Regras em seções, com a liberação automática no topo](29-regras-em-secoes.md) | concluída |
| [30 Editar os campos direto no modal do ambiente](30-edicao-no-modal.md) | concluída |

**Ordem de execução:** a fila de próximas tarefas, que junta a fase 2, a navegação e as chores, está no [README do backlog](../README.md#próximas-tarefas). Nenhuma desta fase está nela agora (a 21 foi entregue em 2026-12-22, a 25 em 2026-12-23, a 30 em 2026-12-24, a 29 em 2026-12-25 e a 26 em 2026-12-26); 13 a 17, 22, 23 e 27 ficam fora da fila por enquanto.

A 18 deixou de existir: virou a 23 em 2026-12-09. A divisão e a ordem de execução estão no [roteiro](../../superpowers/plans/2026-12-04-env-fase2.md), seção "Divisão do restante".
