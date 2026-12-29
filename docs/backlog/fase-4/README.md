# Fase 4 — equipes abertas

Hoje o app serve **uma equipe só, fechada por convite**. A fase 4 abre a entrada: qualquer pessoa com conta Google entra em uma equipe ou cria a sua.

Spec: [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) (aprovada em 2026-12-15; falta o passo do usuário no Google em produção) · ADR: [0013](../../adr/0013-equipes-abertas.md).

A [01](01-entrar-ou-criar-equipe.md) foi dividida em três histórias **em sequência**:

| # | História | Estado |
|---|---|---|
| [01a](01a-isolamento-e-spec.md) | Isolamento entre equipes e spec da fase 4 | concluída |
| [01b](01b-criar-equipe-aberta.md) | Tela de escolha e criar equipe aberta | concluída |
| [01c](01c-entrar-em-equipe.md) | Entrar em uma equipe: convites, busca e pedido | concluída |

Depois da 01, entrou uma história de outro tema, colocada aqui pelo usuário em 2026-12-21 porque a fase 2 já está cheia:

| # | História | Estado |
|---|---|---|
| [02](02-aviso-do-pipeline-por-oidc.md) | Aviso do pipeline por identidade do GitHub Actions (OIDC), sem token ([ADR 0014](../../adr/0014-aviso-do-pipeline-por-oidc.md)) | concluída |
| [03](03-action-com-endereco-embutido.md) | Action com o endereço do .env embutido e `project` opcional ([ADR 0015](../../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md)) | concluída |
| [04](04-escolher-repositorio-da-conexao.md) | Escolher o repositório da conexão ao autorizar o aviso sem token | concluída |

Ordem em relação às outras trilhas: ainda não definida (fora da fila de [próximas tarefas](../README.md#próximas-tarefas)).
