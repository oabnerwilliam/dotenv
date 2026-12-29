# Manutenção (chore) — ajustes, correções e processo

Esta pasta reúne itens pequenos que **não têm spec própria** e não pertencem a uma fase nem a uma iniciativa: ajustes de interface, correções de comportamento, melhorias de processo e dívidas técnicas que apareceram durante o trabalho. Cada item é independente e a ordem é livre, salvo quando a história diz o contrário (`Depende de`).

Numeração própria (`NN-slug.md`), em ordem de criação. Branch `chore/…` ou `fix/…` (com `f2` no nome quando o item mexe em código da fase 2, como `fix/f2-redeploy-e-mesmo-deploy`) e PR com o mesmo prefixo (`chore: …`, `fix: …`). Regra no `CLAUDE.md`, "Git e GitHub". Cada arquivo traz, no cabeçalho, o estado, a branch, de quem depende, a spec que toca e se mexe em tela.

Quando um item nasce de uma ideia ainda sem plano, entra como **esqueleto de planejamento** (estado "a planejar"; formato no [README do backlog](../README.md)). Itens do tipo *Fix* corrigem comportamento que já existe; os de tipo *Chore* melhoram ou reorganizam sem corrigir um erro.

| Item | Tipo | Estado |
|---|---|---|
| [01 Portões locais recortados](01-portoes-locais.md) | chore (processo) | concluída |
| [02 Limpeza de pendências antes da fase 1](02-limpeza-pendencias.md) | chore | concluída |
| [03 Trecho do GitHub Actions usa a action `notify-deploy`](03-action-aviso-pipeline.md) | chore | concluída |
| [04 Trecho do GitHub Actions com a action v2 (só a base)](04-action-v2-base.md) | chore | concluída |
| [05 `safeFetch` cancelável e reserva pela hora do banco](05-safefetch-e-reserva.md) | chore | concluída |
| [06 Ajustes de interface](06-ajustes-de-interface.md) | chore (só front) | a planejar |
| [07 Redeploy é deploy novo; "mesmo deploy" só dentro da janela](07-redeploy-e-mesmo-deploy.md) | fix | concluída |
| [08 Título e status do ticket chegam junto da chave](08-titulo-do-ticket-junto-da-chave.md) | chore | concluída |
| [09 A consulta de tickets não apaga o pedido de nova leitura](09-ticketsync-reset-no-meio.md) | fix | concluída |
| [10 Sem resumo "1/1 alinhado" com um só serviço](10-sem-resumo-com-um-servico.md) | chore | a implementar |
| [11 Paginação dos "Deploys recentes"](11-paginacao-dos-deploys-recentes.md) | chore | concluída |
| [12 Deploy na branch base não marca o ambiente "em uso"](12-deploy-na-base-nao-marca-em-uso.md) | fix | concluída |
| [13 Leitura de redeploy depois de um aviso do mesmo commit](13-leitura-de-redeploy-depois-do-aviso.md) | fix | concluída |
| [14 Limite por token de ingestão e poda do Histórico](14-limite-por-token-de-ingestao.md) | chore | a planejar |
| [15 Modal do ambiente no lugar do drawer](15-modal-do-ambiente.md) | chore (só front) | concluída |
| [16 Modal do ambiente centralizado e animado](16-modal-centralizado.md) | chore (só front) | concluída |
| [17 Mesmo movimento nos outros modais](17-movimento-nos-modais.md) | chore (só front) | a planejar |
| [18 Movimento na troca de rotas](18-movimento-entre-rotas.md) | chore (só front) | concluída |
| [19 O Build aproveita o CI do PR](19-build-aproveita-o-ci-do-pr.md) | chore (processo) | concluída |
| [20 No card livre, a área ao lado do "Reservar" abre o ambiente](20-clique-ao-lado-do-reservar.md) | fix (só front) | a planejar |
| [21 E-mail e token do gerenciador em campos separados](21-credencial-em-dois-campos.md) | chore | a implementar |
| [22 A página "Aviso do pipeline" vira "Deploys"](22-pagina-deploys.md) | chore (só front) | a implementar |
| [23 Liberação por merge: bloquear sem conexão e explicar](23-liberacao-por-merge-sem-conexao.md) | fix | a planejar |
| [24 Explicar os campos de ambiente e de serviço](24-campos-de-ambiente-e-servico.md) | chore (só front) | a planejar |
| [25 Testes locais só o necessário](25-testes-locais-so-o-necessario.md) | chore (processo) | concluída |
| [26 "Adicionar …" nos campos vazios do modal](26-adicionar-nos-campos-vazios.md) | chore (só front) | concluída |

## Relações entre os itens

- **08 e 09** são irmãs: as duas vêm do relato de 2026-12-10 sobre a consulta de tickets e dependem das histórias 11 e 19 da fase 2.
- **07, 09, 10, 12 e 13** corrigem ou ajustam comportamentos da fase 2; as dependências exatas de cada uma estão no cabeçalho do arquivo. A **13** fecha o limite conhecido da **07** (leitura de redeploy depois do aviso).
- **11** (paginação) vinha **depois** da [navegação 02](../navegacao/02-configuracoes-em-subpaginas.md), já concluída: o parâmetro `?avisos=` fica na subpágina "Aviso do pipeline".
- **Ordem de execução:** a fila de próximas tarefas, entre todas as trilhas, está no [README do backlog](../README.md#próximas-tarefas) (20, 21 e 22 na frente; 10 na 6).
- **06** inclui uma mudança visual grande nos cards do board: o design é ajustado e volta para o usuário aprovar antes de implementar.
- **03 e 04** dependem da história 05 da fase 2 (aviso do pipeline); a 04 depende da 03.
- **05** depende da história 07 da fase 2 (leitura de deploys).
- **16** depende da 15 (o modal que ela criou).
- **17** e **18** reaproveitam a base de movimento da 16 ([spec](../../superpowers/specs/2026-12-17-env-movimento-design.md)).
