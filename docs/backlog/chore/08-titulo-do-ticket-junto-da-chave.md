# Chore 08 — Título e status do ticket chegam junto da chave

**Estado:** a planejar (rascunho inicial) · **Branch:** `fix/f2-titulo-ticket-junto-da-chave` · **Depende de:** 11, 19 · **Spec:** fase 2, ticket do gerenciador · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-10

## O problema

Num deploy que preenche o ticket pela branch (história 19), a tela mostra primeiro só a **chave**; o **título** e o **status** aparecem depois, com atraso. Em um caso, só depois de recarregar a página (F5).

## Causa (lida no código, ainda não reproduzida)

- `fillTickets` (`apps/api/src/pipeline-notice/observation-applier.ts`) grava só a chave, extraída da branch. Título e status vêm de outra chamada, à plataforma de tarefas.
- Para essa chamada não esperar o intervalo normal (`TRACKER_SYNC_INTERVAL_SECONDS`, 300 s), o aplicador zera `ticketsTriedAt` do projeto. O agendador (`TICK_MS` = 30 s) pega o projeto na próxima volta.
- A tela busca o board a cada 30 s (`useBoard.ts`).
- Soma: até uns 60 s mesmo quando tudo funciona.
- **Corrida (a investigar):** se uma consulta do projeto já estava em andamento, ao terminar ela grava `ticketsTriedAt = agora` e apaga o "zerado". Ela tinha lido as chaves antes do deploy, então não trouxe o ticket novo, e o projeto espera o intervalo cheio (até 5 min). A parte B corrige isso (ver abaixo); esta história cobre o resto.
- Se a conexão de tarefas não é de um tipo que a API sabe ler, o título nunca chega sozinho (a origem do ticket fica a do deploy).

## Proposta (a decidir com o usuário)

**Consultar o ticket novo na hora**, logo depois de gravar a chave:

- Fora da transação do aplicador, com prazo curto (alguns segundos), para o aviso do pipeline não ficar preso à plataforma de tarefas.
- Só para os ambientes que ganharam chave agora; reaproveita o leitor de `ticket-sync.service.ts` (reserva do projeto, adaptador, `save` com a trava do projeto).
- Falha ou prazo estourado: a chave fica gravada e o agendador completa depois (a parte B garante que ele não espere o intervalo cheio).

## Decisões em aberto

1. **Prazo da consulta imediata** (sugestão: 3 a 5 s) e o que fazer quando estoura.
2. **Resposta do aviso do pipeline:** esperar a consulta ou disparar em segundo plano? Esperar deixa o aviso mais lento e acopla à plataforma de tarefas; segundo plano é mais simples de reverter.
3. **Tela:** buscar o board de novo logo depois de um deploy (hoje até 30 s) ou deixar como está?
4. **Evento no histórico:** o título e o status entram no mesmo evento "Editado" da chave ou num evento próprio (hoje a consulta periódica grava o seu)?
5. **Conexão que a API não sabe ler:** só documentar o limite ou mostrar um aviso na tela?

## Testes (TDD, a detalhar na aprovação)

- Integração da API: deploy preenche a chave e a consulta imediata grava título e status no mesmo ciclo; adaptador lento ou com erro deixa só a chave e não derruba o aviso.
- O aviso do pipeline continua idempotente (a mesma observação nunca vira dois eventos).

## Critérios de aceite

- [ ] Depois de um deploy que preenche o ticket, título e status aparecem sem esperar o intervalo de 5 min.
- [ ] Falha da plataforma de tarefas não impede a gravação da chave nem o aviso do pipeline.
- [ ] Testes de integração cobrem o caso feliz, o lento e o com erro.
- [ ] Portões verdes e parecer do revisor.

## Plano de implementação

A escrever na aprovação, depois de decidir os pontos acima.
