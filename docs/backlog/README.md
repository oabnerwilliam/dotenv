# Backlog — visão geral

**Atualizado em:** 2026-12-31 (arq 04 concluída) · **Fonte da verdade do estado:** a linha `**Estado:**` de cada arquivo de história. Esta página resume; se houver divergência, vale o arquivo da história (e esta página deve ser corrigida).

## Como as pastas se chamam

Aqui as pastas são chamadas de **trilhas**. Cada trilha reúne histórias de um mesmo tipo de trabalho:

| Trilha | Pasta | O que é | Numeração e branch |
|---|---|---|---|
| **Fase** | `fase-1/`, `fase-2/`, `fase-3/`, `fase-4/` | Um marco do produto, com spec própria. As histórias entregam funcionalidade nova (a fase 3 entrega infraestrutura, sem mudar o produto). | `NN` (recomeça a cada fase); `feat/f2-NN-slug`, `chore/f3-NN-slug`, `feat/f4-NN-slug` |
| **Manutenção** (chore) | `chore/` | Ajustes, correções e processo, sem spec própria. Cada item é pequeno e de ordem livre. | `NN`; `chore/…` ou `fix/…` |
| **Iniciativa** | `navegacao/`, `onboarding/`, `arquitetura/` | Um tema que atravessa várias telas, dividido em histórias **sequenciais**, com spec própria. | `NN`; `feat/nav-NN-slug`, `feat/onb-NN-slug`, `chore/arq-NN-slug` |

Também há [`pendencias.md`](pendencias.md): sugestões e limites conhecidos que ainda não viraram história.

## Estados usados

| Estado | Significa |
|---|---|
| **concluída** | Mergeada na `main`. |
| **a implementar** | Plano aprovado; espera a vez. |
| **plano completo, aguardando aprovação** | Plano escrito; falta o aval do usuário. |
| **a planejar** | Só há o esqueleto de planejamento (abaixo); o plano é escrito quando chegar a vez. |

### Esqueleto de planejamento

É a história registrada antes de ter plano: guarda o que já foi decidido para não se perder, sem fingir que está pronta para implementar. Estado **a planejar**. Tem:

- **Cabeçalho:** estado, branch, dependências, trechos da spec e se há tela nova ou alterada, e a data da decisão (e de onde veio: pendência, pedido do usuário, outra história).
- A frase "Esqueleto de planejamento. O plano é escrito quando chegar a vez da história."
- **A história** em uma frase ("Como …, quero …, para …").
- **Direção** ou **Decisões**: o que o usuário já decidiu, com data.
- **A ver no planejamento:** as perguntas em aberto e os pontos de contato com outras histórias.

Não tem tarefas, testes detalhados nem critérios de aceite fechados: isso entra no planejamento (passo 1 do fluxo no `CLAUDE.md`), que confere o esqueleto contra o código e a spec da época, completa o plano e o leva à aprovação. Quando uma pendência vira esqueleto, a linha sai de `pendencias.md`.

## Resumo

| Trilha | Concluídas | A implementar | Em planejamento | Total |
|---|---|---|---|---|
| Fase 1 | 20 | 0 | 0 | 21 (a 12 foi substituída pela infra em VPS) |
| Fase 2 | 21 | 1 | 7 | 29 (a 18 não existe) |
| Fase 3 | 8 | 1 | 1 | 10 |
| Fase 4 | 6 | 0 | 0 | 6 (a 01 foi dividida em 01a, 01b e 01c) |
| Manutenção | 18 | 2 | 6 | 26 |
| Navegação | 5 | 0 | 0 | 5 |
| Onboarding | 0 | 2 | 0 | 2 |
| Arquitetura | 4 | 0 | 5 | 9 |

Nada em desenvolvimento. A landing page ([09 da fase 3](fase-3/09-landing-page.md)) saiu no [PR #134](https://github.com/oabnerwilliam/dotenv/pull/134). O app está publicado na VPS (fase 3), e três testes do Deploy ficaram em [`pendencias.md`](pendencias.md). O restante espera a vez.

---

## Próximas tarefas

Ordem geral de prioridade entre as trilhas, definida pelo usuário em 2026-12-11; a arquitetura do web foi para o topo em 2026-12-30. **Pausada em 2026-12-12:** a [fase 3](fase-3/README.md) vem primeiro. A fila voltou em 2026-12-23. Pega sempre a **primeira linha não concluída**; ao concluir uma, ela sai daqui (e ganha o merge no arquivo da história).

| # | Trilha e história | Estado | O que tem pela frente |
|---|---|---|---|
| 1 | Arquitetura · [05 a 09](arquitetura/README.md), uma por área | a planejar | Em sequência. |
| 2 | Chore · [20 Clique ao lado do "Reservar"](chore/20-clique-ao-lado-do-reservar.md) | a planejar | Relato de 2026-12-26. Correção pequena, só CSS. |
| 3 | Chore · [21 E-mail e token em campos separados](chore/21-credencial-em-dois-campos.md) | a implementar | Plano aprovado em 2026-12-28. Vem antes da onboarding 01, que usa os campos. |
| 4 | Onboarding · [01 Textos e dicas](onboarding/01-textos-e-dicas.md) | a implementar | Plano aprovado em 2026-12-23. A 29 já foi entregue; começa conferindo as permissões com um token real e pelas telas. |
| 5 | Onboarding · [02 Guia do admin e tour do membro](onboarding/02-guia-e-tour.md) | a implementar | Plano aprovado em 2026-12-23. Depois da 01. |
| 6 | Chore · [10 Sem resumo "1/1 alinhado" com um só serviço](chore/10-sem-resumo-com-um-servico.md) | a implementar | Decidido em 2026-12-10 (opção B). |
| 7 | Fase 3 · [10 Homologação na mesma VPS](fase-3/10-homologacao.md) | a implementar | Plano aprovado em 2026-12-30. Depois do merge há passos do usuário na VPS, no DNS, no Google e no GitHub. |

### Fora da fila (sem ordem definida)

Ainda não entraram na ordem de prioridade; entram quando o usuário decidir.

- **Fase 2:** [23](fase-2/23-ligar-observacoes-guardadas.md) (a implementar), [27](fase-2/27-identidade-e-atribuir-a-mim.md) (a dependência da nav 04 já está cumprida), [22](fase-2/22-varias-branches-base.md), [13](fase-2/13-sync-na-interface.md) e os adaptadores [14](fase-2/14-adaptador-gitlab.md) a [17](fase-2/17-adaptador-taiga.md) (quando uma equipe pedir).
- **Chore:** [06 Ajustes de interface](chore/06-ajustes-de-interface.md) (a planejar; tem mudança visual grande, que volta para o usuário aprovar), [14 Limite por token de ingestão](chore/14-limite-por-token-de-ingestao.md) (a planejar) e, depois da 16, o movimento nos [outros modais](chore/17-movimento-nos-modais.md) (17, a planejar). Também [23 Liberação por merge sem conexão](chore/23-liberacao-por-merge-sem-conexao.md) e [24 Campos de ambiente e serviço](chore/24-campos-de-ambiente-e-servico.md) (a planejar).
- **Fase 3** (em execução, à frente desta fila): a publicação em VPS com Docker, [seis histórias sequenciais](fase-3/README.md) ([spec da infra](../superpowers/specs/2026-12-01-infra-vps-design.md)).
- **Fase 4:** [01 Entrar em uma equipe ou criar a sua](fase-4/01-entrar-ou-criar-equipe.md), dividida em [01a](fase-4/01a-isolamento-e-spec.md) e [01b](fase-4/01b-criar-equipe-aberta.md) (concluídas) e [01c](fase-4/01c-entrar-em-equipe.md) (concluídas); [02 Aviso do pipeline por OIDC](fase-4/02-aviso-do-pipeline-por-oidc.md) (concluída); [03 Action com endereço embutido e `project` opcional](fase-4/03-action-com-endereco-embutido.md) (concluída); [04 Escolher o repositório da conexão](fase-4/04-escolher-repositorio-da-conexao.md) (concluída).
- **Pendências** sem história: [`pendencias.md`](pendencias.md).

---

## Fase 2 — integrações e neutralidade de plataforma

[Pasta](fase-2/) · [Índice da fase](fase-2/README.md) · Spec: [fase 2](../superpowers/specs/2026-12-01-env-fase2-design.md)

**Concluídas (21):**

| # | História |
|---|---|
| 01 | Neutralização do modelo e da interface |
| 02 | Conexões da equipe |
| 03 | Projeto e serviço usam as conexões |
| 04 | Consistência de branches com base neutra |
| 05 | Aviso do pipeline |
| 06 | Adaptador GitHub (conexão e listas) |
| 07 | Leitura de deploys do GitHub (consulta periódica) |
| 08 | Adaptador Jira (tarefas) |
| 09 | Importação de serviços e ambientes |
| 10 | Aplicar observações ao ambiente |
| 11 | Ticket vindo do gerenciador |
| 12 | Estado do PR/MR e Regras |
| 19 | Ticket pela branch deployada |
| 20 | Dev pelo ticket e combobox de Dev e QA |
| 21 | Botão "Usar" no modal do ambiente (com a regra "em uso exige Dev") |
| 24 | Leituras das conexões (código e tarefas, em abas) |
| 25 | Deploy em ambiente reservado vira aviso |
| 26 | Liga/desliga das automações por projeto ([PR #161](https://github.com/oabnerwilliam/dotenv/pull/161)) |
| 28 | "Atualizar o board" roda as leituras e a regra do merge (admin) |
| 29 | Regras em seções, com a liberação automática no topo ([PR #159](https://github.com/oabnerwilliam/dotenv/pull/159)) |
| 30 | Editar os campos direto no modal do ambiente ([PR #156](https://github.com/oabnerwilliam/dotenv/pull/156)) |

**Faltam (8):** a coluna **Fila** é a posição em [Próximas tarefas](#próximas-tarefas).

| # | História | Estado | Fila |
|---|---|---|---|
| [23](fase-2/23-ligar-observacoes-guardadas.md) | Ligar deploys guardados a ambientes e serviços novos | a implementar | — |
| [27](fase-2/27-identidade-e-atribuir-a-mim.md) | Identidade do membro nas plataformas e "atribuir a mim" (a nav 04 já foi entregue) | a planejar | — |
| [22](fase-2/22-varias-branches-base.md) | Várias branches base por serviço | a planejar | — |
| [13](fase-2/13-sync-na-interface.md) | Sync na interface (indicadores no board e no modal do ambiente) | a planejar | — |
| [14](fase-2/14-adaptador-gitlab.md) | Adaptador GitLab | a planejar | — |
| [15](fase-2/15-adaptador-azure-devops.md) | Adaptador Azure DevOps | a planejar | — |
| [16](fase-2/16-adaptador-bitbucket.md) | Adaptador Bitbucket | a planejar | — |
| [17](fase-2/17-adaptador-taiga.md) | Adaptador Taiga | a planejar | — |

---

## Fase 3 — hospedagem em VPS com Docker

[Pasta](fase-3/) · [Índice da fase](fase-3/README.md) · Spec: [infra em VPS](../superpowers/specs/2026-12-01-infra-vps-design.md) (substitui a antiga história 12 da fase 1)

Seis histórias **em sequência** (cada PR depende do anterior), mais a 07 (sem prazo) e a 08 (páginas públicas), registradas depois; as que faltam planejar têm só o esqueleto. O usuário as puxou em 2026-12-12, à frente da fila de próximas tarefas. Passos dele (domínio e VPS) antes da 04.

| # | História | Estado | Fila |
|---|---|---|---|
| [01](fase-3/01-teste-do-gotrue.md) | Teste descartável do GoTrue isolado (portão de risco; [ADR 0009](../adr/0009-gotrue-isolado.md)) | concluída | — |
| [02](fase-3/02-dockerfiles-de-producao.md) | Dockerfiles de produção e `trust proxy` | concluída | — |
| [03](fase-3/03-compose-de-producao.md) | Compose de produção, Caddy e migração (testado em máquina local) | concluída | — |
| [04](fase-3/04-vps-e-primeiro-deploy.md) | Preparar a VPS e primeiro deploy (DNS, endurecimento, segredos, Google de produção) | concluída | — |
| [05](fase-3/05-pipeline-de-imagens.md) | Pipeline de imagens (GitHub Actions para GHCR), deploy e rollback | concluída | — |
| [06](fase-3/06-backup-e-operacao.md) | Backup, restauração testada e documento de operação | concluída | — |
| [07](fase-3/07-deploy-sem-queda.md) | Deploy sem queda (depende da 05; sem prazo) | a planejar | — |
| [08](fase-3/08-paginas-publicas.md) | Páginas públicas: sobre, privacidade e termos (pedidas pelo Google) | concluída | — |
| [09](fase-3/09-landing-page.md) | Landing page no `/` | concluída | — |
| [10](fase-3/10-homologacao.md) | Homologação na mesma VPS ([spec](../superpowers/specs/2026-12-30-homologacao-design.md)) | a implementar | 7 |

---

## Fase 4 — equipes abertas

[Pasta](fase-4/) · [Índice da fase](fase-4/README.md) · Spec: [fase 4](../superpowers/specs/2026-12-15-env-fase4-design.md) (aprovada em 2026-12-15)

| # | História | Estado | Fila |
|---|---|---|---|
| [01a](fase-4/01a-isolamento-e-spec.md) | Isolamento entre equipes e spec da fase 4 | concluída | — |
| [01b](fase-4/01b-criar-equipe-aberta.md) | Tela de escolha e criar equipe aberta | concluída | — |
| [01c](fase-4/01c-entrar-em-equipe.md) | Entrar em uma equipe: convites, busca e pedido | concluída | — |
| [02](fase-4/02-aviso-do-pipeline-por-oidc.md) | Aviso do pipeline por identidade do GitHub Actions (OIDC), sem token ([ADR 0014](../adr/0014-aviso-do-pipeline-por-oidc.md)) | concluída | — |
| [03](fase-4/03-action-com-endereco-embutido.md) | Action com o endereço do .env embutido e `project` opcional ([ADR 0015](../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md)) | concluída | — |
| [04](fase-4/04-escolher-repositorio-da-conexao.md) | Escolher o repositório da conexão ao autorizar o aviso sem token | concluída | — |

---

## Manutenção (chore)

[Pasta](chore/)

**Concluídas (18):** 01 Portões locais recortados · 02 Limpeza de pendências · 03 Trecho do GitHub Actions usa a action `notify-deploy` · 04 Action v2 (só a base do .env) · 05 `safeFetch` cancelável e reserva pela hora do banco · 12 Deploy na branch base não marca o ambiente "em uso" ([PR #99](https://github.com/oabnerwilliam/dotenv/pull/99)) · 07 Redeploy é deploy novo; "mesmo deploy" só dentro da janela ([PR #101](https://github.com/oabnerwilliam/dotenv/pull/101)) · 13 Leitura de redeploy depois de um aviso do mesmo commit ([PR #103](https://github.com/oabnerwilliam/dotenv/pull/103)) · 15 Modal do ambiente no lugar do drawer ([PR #131](https://github.com/oabnerwilliam/dotenv/pull/131)) · 16 Modal do ambiente centralizado e animado ([PR #133](https://github.com/oabnerwilliam/dotenv/pull/133)) · 18 Movimento na troca de rotas · [19 O Build aproveita o CI do PR](chore/19-build-aproveita-o-ci-do-pr.md) · [08 Título e status do ticket junto da chave](chore/08-titulo-do-ticket-junto-da-chave.md) e [09 Consulta de tickets não apaga o pedido de nova leitura](chore/09-ticketsync-reset-no-meio.md) ([PR #157](https://github.com/oabnerwilliam/dotenv/pull/157)) · [11 Paginação dos "Deploys recentes"](chore/11-paginacao-dos-deploys-recentes.md) ([PR #160](https://github.com/oabnerwilliam/dotenv/pull/160)) · [25 Testes locais só o necessário](chore/25-testes-locais-so-o-necessario.md) ([PR #166](https://github.com/oabnerwilliam/dotenv/pull/166)) · [26 "Adicionar …" nos campos vazios do modal](chore/26-adicionar-nos-campos-vazios.md) ([PR #167](https://github.com/oabnerwilliam/dotenv/pull/167)) · [22 A página "Aviso do pipeline" vira "Deploys"](chore/22-pagina-deploys.md) ([PR #168](https://github.com/oabnerwilliam/dotenv/pull/168)).

**Faltam (8):**

| # | Item | Tipo | Estado | Fila |
|---|---|---|---|---|
| [20](chore/20-clique-ao-lado-do-reservar.md) | No card livre, a área ao lado do "Reservar" abre o ambiente | fix | a planejar | 2 |
| [21](chore/21-credencial-em-dois-campos.md) | E-mail e token do gerenciador em campos separados | chore | a implementar | 3 |
| [10](chore/10-sem-resumo-com-um-servico.md) | Sem resumo "1/1 alinhado" quando o ambiente tem um só serviço | chore | a implementar | 6 |
| [23](chore/23-liberacao-por-merge-sem-conexao.md) | Liberação por merge: bloquear sem conexão e explicar | fix | a planejar | — |
| [24](chore/24-campos-de-ambiente-e-servico.md) | Explicar os campos de ambiente e de serviço | chore | a planejar | — |
| [06](chore/06-ajustes-de-interface.md) | Ajustes de interface (tabela de deploys, dicas dos campos, cards compactos do board) | chore | a planejar | — |
| [14](chore/14-limite-por-token-de-ingestao.md) | Limite por token de ingestão e poda do Histórico | chore | a planejar | — |
| [17](chore/17-movimento-nos-modais.md) | Mesmo movimento nos outros modais | chore | a planejar | — |

---

## Navegação — Configurações em subpáginas, casca fixa, Equipe e menu do usuário

[Pasta](navegacao/) · [Índice](navegacao/README.md) · Spec: [navegação](../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md) (aprovada em 2026-12-10)

Cinco histórias **em sequência** (cada PR depende do anterior), na ordem em que foram feitas; a 05 entrou depois e foi feita antes da 02. Todas concluídas:

| # | História | Estado | Fila |
|---|---|---|---|
| [01](navegacao/01-casca-fixa.md) | Casca fixa (menu e nav presos, nav que some e volta) e menu lateral redimensionável | concluída | — |
| [05](navegacao/05-menu-do-projeto.md) | Menu lateral como menu do projeto (trocar e criar projeto pelo select da nav) | concluída | — |
| [02](navegacao/02-configuracoes-em-subpaginas.md) | Configurações em subpáginas, com grupo expansível no menu | concluída | — |
| [03](navegacao/03-grupo-equipe.md) | Grupo Equipe no rodapé do menu e página Visão geral | concluída | — |
| [04](navegacao/04-menu-do-usuario.md) | Avatar e menu do usuário (sai Membros, Conexões e Configurações do dropdown) | concluída | — |

---

## Arquitetura — o web num padrão só

[Pasta](arquitetura/) · [Índice](arquitetura/README.md) · Spec: [arquitetura do web](../superpowers/specs/2026-12-30-web-arquitetura-design.md) (aprovada em 2026-12-30)

Nove histórias **em sequência**: estão concluídas a [01](arquitetura/01-padrao-e-board.md) (piloto no board, [PR #173](https://github.com/oabnerwilliam/dotenv/pull/173)), a [02](arquitetura/02-environment-actions.md) (`environment` e `actions`, [PR #174](https://github.com/oabnerwilliam/dotenv/pull/174)), a [03](arquitetura/03-settings.md) (`settings`, [PR #175](https://github.com/oabnerwilliam/dotenv/pull/175)) e a [04](arquitetura/04-pipeline-notice-connections.md) (`pipeline-notice` e `connections`, [PR #176](https://github.com/oabnerwilliam/dotenv/pull/176)). As outras cinco são esqueletos, escritos quando chegar a vez.

---

## Onboarding — explicações nas telas, guia do admin e tour do membro

[Pasta](onboarding/) · [Índice](onboarding/README.md) · Spec: [onboarding](../superpowers/specs/2026-12-23-onboarding-design.md) (aprovada em 2026-12-23)

Duas histórias **em sequência**.

| # | História | Estado | Fila |
|---|---|---|---|
| [01](onboarding/01-textos-e-dicas.md) | Textos e dicas nas telas, com o passo a passo dos tokens | a implementar | 4 |
| [02](onboarding/02-guia-e-tour.md) | Guia de primeiros passos do admin e tour do membro | a implementar | 5 |

---

## Fase 1 — fundação (concluída)

[Pasta](fase-1/) · 20 das 21 histórias concluídas: monorepo, base visual, login e equipe, membros e convites, projetos e navegação, configurações, board e drawer, editar, reservar, bloquear, histórico, ajustes, erros e estados, religar membro, troca de e-mail e de conta, conflito nas Configurações e avisos de falha. A 12 (Publicação) foi substituída pela infra em VPS.

---

## Como manter esta página

Ao fechar uma história: trocar a linha `**Estado:**` no arquivo dela, atualizar a tabela da trilha e a linha do **Resumo** aqui, tirar a linha de **Próximas tarefas** (a fila anda; renumerar a coluna **Fila** das tabelas das trilhas) e atualizar o índice da trilha (`fase-2/README.md`, `fase-3/README.md`, `fase-4/README.md`, `chore/README.md`, `navegacao/README.md` ou `onboarding/README.md`).

A ordem das próximas tarefas é do usuário: mudar só quando ele pedir. As dependências da fila já estão cumpridas ou respeitadas pela própria ordem (a 25 já pode ir: a 21 está pronta).
