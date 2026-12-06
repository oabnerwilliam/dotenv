# 07 — Leitura de deploys do GitHub (consulta periódica)

**Estado:** concluída · **Depende de:** 05, 06 · **Spec:** fase 2, §5.3 (leitura nativa), §5.1 (porta de código), §7, §11 · **Tela:** nova (painel "Leitura do código") e alterada (lista de deploys recentes)

Como admin, quero que o .env pergunte ao GitHub quais deploys cada serviço recebeu, para ver a atividade dos ambientes sem editar o pipeline.

## O que a história faz

A API passa a ler, de tempos em tempos, os deploys bem-sucedidos de cada serviço que tem repositório, pela conexão de código do projeto, e os guarda como **observações de deploy** (a mesma estrutura do aviso do pipeline, com a fonte `code`). A tela de Configurações mostra o estado da leitura por serviço e permite "Atualizar agora".

## Decisões do usuário

1. (2026-12-06) **Consulta periódica**, não webhook: funciona já no computador do usuário, sem endereço público. Webhooks entram com a publicação.
2. (2026-12-06) **Só guardar e mostrar.** Nada muda o board: aplicar branch, data e status ao ambiente fica para as histórias de regras e de sync, depois das histórias 09, 10 e 11 da fase 1.

## Decisões técnicas (sessão autônoma, registradas no PR)

- **Adaptador GitHub:** `listDeployments(conexão, repositório, desde)` usa `GET /repos/{dono}/{nome}/deployments` (páginas de 50, até 3, parando no primeiro deploy anterior ao corte) e, para cada um, `GET .../deployments/{id}/statuses?per_page=1`. Só conta o deploy cujo status mais recente é `success`; a hora é a desse status. No máximo 30 deploys por chamada (os mais novos). 404 na lista = sem deploys visíveis; 404 nos status = aquele deploy fica de fora, os outros seguem.
- **Branch:** vem do `ref` do deploy. Quando o `ref` é um commit (não uma branch), o deploy é descartado: uma sigla de commit no lugar da branch enganaria a consistência.
- **Origem `code`** (já existia no enum `Origin`): nenhuma migração de enum. A migração só acrescenta quatro colunas em `services`: `deploys_tried_at`, `deploys_synced_at`, `deploys_error`, `deploys_claim_until`. Sem tabela nova, então o RLS que já cobre `services` basta.
- **Janela de leitura:** primeira leitura, últimos 7 dias; as seguintes, desde uma hora antes da última que deu certo (sobreposição para o deploy que ainda estava em andamento; as repetidas caem na chave de deduplicação). Só uma leitura bem-sucedida avança o ponto.
- **Deduplicação:** chave = projeto, serviço e id do deploy na plataforma. Contra o aviso do pipeline: se o aviso já contou o mesmo deploy (mesmo serviço, ambiente sem diferenciar maiúsculas, e commit), a leitura não repete; se o aviso chega depois, ele apaga a observação lida equivalente. O aviso vence por ser explícito (spec §5.3).
- **Agendador sem infraestrutura nova:** um temporizador dentro da API (`DeployReaderScheduler`, a cada 30 s, sem impedir o encerramento) lê até 10 serviços vencidos por rodada. A garantia com mais de uma instância é do banco: cada serviço é **reservado** com um `UPDATE ... WHERE claim_until IS NULL OR claim_until < agora` (5 min); só quem o reservou o lê, e a reserva expira sozinha se a instância cair. `CODE_SYNC_INTERVAL_SECONDS` (padrão 300, mínimo 60, 0 desliga).
- **Falha nunca bloqueia nada:** erro de um serviço é guardado com o motivo (`invalid_credential`, `no_access`, `rate_limited`, `unavailable`) e os outros seguem. O log traz só ids e o tipo do erro, nunca a mensagem da plataforma nem o token.
- **"Atualizar agora"** (`POST /projects/:project/deploy-reading/refresh`, só admin): lê já os serviços do projeto em paralelo, pulando os lidos há menos de 30 s. Devolve o estado da leitura.
- **Casamento de ambiente** igual ao do aviso (campo "ambiente no pipeline" ou nome, sem diferenciar maiúsculas, nunca adivinha); o código foi extraído para `pipeline-notice/observations.ts` e é usado pelas duas entradas.
- **Trocar o repositório de um serviço** zera o estado da leitura dele (o ponto onde o anterior parou não vale para o novo).
- **A tela** usa a mesma consulta do aviso (`reading` entra em `PipelineNoticeView`; cada observação ganha `source`). "Avisos recentes" virou "Deploys recentes", com uma `Tag` de origem.

## Critérios de aceite

- [x] Um serviço com repositório numa conexão de código com leitura tem seus deploys bem-sucedidos guardados como observações, ligadas ao ambiente e ao serviço cadastrados quando o nome casa.
- [x] Ler o mesmo deploy de novo não duplica; o aviso do pipeline do mesmo deploy vale mais que a leitura, qualquer que seja a ordem de chegada.
- [x] Só lê quando passou o intervalo; duas leituras simultâneas não leem o mesmo serviço duas vezes (reserva no banco); a reserva vencida é reassumida.
- [x] Falha numa plataforma ou num serviço é mostrada (com o motivo, em texto) sem derrubar os outros e sem expor token nem texto da plataforma.
- [x] Projeto arquivado, sem conexão, sem repositório ou com plataforma sem adaptador nunca é lido.
- [x] "Atualizar agora" é só de admin, isolado por equipe, e respeita o intervalo mínimo de 30 s.
- [x] A tela cobre sem conexão, com serviços (lido, falhou, aguardando), membro (sem botão) e erro ao atualizar; funciona só com teclado e a 375px.
- [x] Nenhuma mudança no board, no status nem no histórico dos ambientes.
- [x] A varredura de neutralidade continua verde.
- [x] Os cinco portões verdes.

## Pareceres da revisão (2026-12-06)

Parecer do revisor: **APROVADO**, sem bloqueantes. Destino de cada sugestão:

| Sugestão | Destino |
|---|---|
| Commit abreviado no aviso não casava com o commit inteiro da plataforma | **Corrigido no PR** (casa por prefixo, nos dois sentidos; teste de integração) |
| "Atualizar agora" sem teto de concorrência | **Corrigido no PR** (levas de 3 serviços; teste com 8 serviços) |
| Liberar a reserva sem conferir de quem é nem o repositório | **Corrigido no PR** (a gravação confere a reserva e o repositório; teste da troca no meio da leitura) |
| O tempo limite não cancela a chamada; conferência do aviso e gravação em passos separados; relógio de cada instância; 401/403 num status derruba a leitura; deploy longo fora da janela | **Registrado** em `docs/backlog/pendencias.md`, com a história que vai tocar o código |
| Limite de 30 deploys por rajada; poda compartilhada com os avisos | **Registrado** (já estavam nas pendências desta história) |

## Fora de escopo

- Webhooks, aplicar branches, data e status ao ambiente, Restaurar, liberação automática, pull requests (histórias de regras e de sync).
- Importar os *environments* do repositório como ambientes (história de importação; o método `listEnvironments` segue sem rota).
- Avisar quando o token tem permissão de escrita (pendência registrada).

## Plano

1. Adaptador: `listDeployments` no GitHub, com testes de página, corte, status, `ref` de commit e falhas.
2. Contrato: `source` na observação e `reading` na visão do aviso (`packages/shared`).
3. Banco: quatro colunas em `services`.
4. API: `DeployReaderService` (ler, reservar, deduplicar), agendador, rota "Atualizar agora"; extrair o casamento para `observations.ts`; o aviso apaga o gêmeo lido.
5. Design: `App-Config-Leitura*.html` e `SCREENS.md`.
6. Web: `CodeReadingPanel`, `useRefreshReading`, origem na lista.
7. Testes: unitários, integração (`apps/api/test/deploy-reader.int-spec.ts`), e2e.
8. Docs: `.env.example`, README da fase, esta história, pendências.
