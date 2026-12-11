# 28 — "Atualizar o board" roda as leituras e a regra do merge

**Estado:** a planejar · **Branch:** `feat/f2-28-atualizar-board-roda-leituras` · **Depende de:** 07, 11, 12, 24 (todas concluídas) · **Spec:** fase 2, §8 ("Liberação automática"), §5.3 · **Tela:** alterada (linha de status do board) · **Decidido em 2026-12-11** (pedido do usuário, depois de testar a liberação pelo PR mesclado)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como admin do projeto, quero que o ícone "Atualizar o board" confira de uma vez os PRs mesclados, os deploys e os tickets, e me diga o que liberou e o que falhou, para eu não esperar o relógio do agendador nem abrir três telas.

## O problema

O usuário testou as duas regras de liberação em 2026-12-11. A do status do ticket funcionou na hora. A do PR mesclado não: mesclou o PR, usou "Atualizar agora" da conexão de código, deu F5 várias vezes, e o ambiente só foi liberado quase 5 minutos depois, pelo agendador.

Causa, lida no código:

- `MergeReleaseService.readDue()` só é chamado pelo `MergeReleaseScheduler`. Nenhuma rota o dispara.
- O agendador acorda a cada 30 s, mas cada projeto só é relido depois de `RELEASE_CHECK_INTERVAL_SECONDS` (padrão **300 s**, mínimo 60 s).
- O "Atualizar agora" da conexão de código (`POST deploy-reading/refresh`) só lê **deploys**. O F5 só relê o que o banco já tem.
- O ícone "Atualizar o board" só refaz `GET /projects/:slug/board`: não consulta nenhuma plataforma externa.
- No front, o "Atualizar agora" de deploys só atualiza o cache da leitura de deploys, não o board.

## Decisões (usuário, 2026-12-11)

1. **O ícone "Atualizar o board" (`StatusLine`) passa a rodar, para admin, três leituras juntas:** a regra do merge, os deploys e os tickets. Cada uma sem derrubar as outras.
2. **Membro que não é admin continua só recarregando o board**, como hoje. A regra de que só admin dispara leitura externa não muda.
3. **Ordem: regra do merge primeiro, depois deploys, depois tickets.** Se os deploys rodassem antes e o CD da base já tivesse rodado, a branch do serviço no ambiente viraria a base e a regra do merge pularia o serviço (ver a pendência da história 12 sobre o ambiente com todos os serviços na base).
4. **Falha de uma leitura aparece como aviso na tela**, dizendo qual leitura não foi conferida. As outras seguem. "Na dúvida, não libera" continua valendo.
5. **Liberação aparece como mensagem**, com o nome do ambiente liberado (por `<EnvName>`), na linha de status ao lado do ícone. O histórico do ambiente continua recebendo o evento com o motivo, como quando o agendador libera.
6. **Uma história só** (usuário preferiu não dividir em duas).

## A ver no planejamento

- **Rota nova** `POST /projects/:slug/refresh` (só admin) orquestrando os três serviços, ou chamada às três rotas que já existem? A rota nova evita três idas e vindas e deixa a ordem no servidor.
- **Contrato em `packages/shared`:** a resposta precisa dizer quais ambientes foram liberados e quais leituras falharam. Também resolve, para as três leituras, o ponto da história 13 de dizer se a leitura de fato aconteceu (dentro dos 30 s, sem ambientes ligados, com outra instância lendo).
- **`MergeReleaseService.releaseNow(projectId)`:** reaproveitar `readOne` (reserva no banco, `check`, registro da tentativa) sem esperar o intervalo; manter a reserva para duas instâncias não lerem o mesmo projeto. Decidir se respeita o espaçamento mínimo de 30 s como as outras leituras e se ignora o projeto com `releaseOnMerge` desligado.
- **Como `check` devolve o que liberou** (hoje devolve nada e só grava o evento): precisa retornar os ambientes liberados e distinguir "falhou a consulta" de "nada a liberar".
- **Módulos:** o módulo que monta a orquestração importa `MergeReleaseModule`, `DeployReaderModule` e `TicketSyncModule`; cuidar para não criar importação circular.
- **Front:** o botão passa a ser mutação para admin (e `refetch` só para membro); depois da resposta, refazer o board e as consultas de leitura (deploys e tickets). Texto de status e aviso com os componentes e tokens existentes (status nunca só por cor); estados carregando, sucesso com liberação, falha parcial e falha total. Conferir se o "Atualizar agora" das duas abas das Leituras (24) continua, ou se também roda a regra do merge.
- **Pontos de contato com `pendencias.md`:** a pendência "ambiente com todos os serviços na base (a `main` reimplantada depois do merge) fica 'em uso' sem liberação" (história 12, 2026-12-10), a de "última conferência e motivo no painel Regras" e a da consulta por serviço e branch (limite de chamadas), todas hoje destinadas à história 13. Decidir quais esta história resolve e quais ficam para a 13.
- **Intervalo padrão de 300 s:** com o botão, a espera passa a ser opcional. Confirmar se o padrão continua, ou se baixa para 60 s.
- Ajustar a spec: §8 ("Liberação automática": o botão também a dispara) e §7 (linha de status do board).
