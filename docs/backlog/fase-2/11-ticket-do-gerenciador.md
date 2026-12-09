# 11 — Ticket vindo do gerenciador

**Estado:** concluída · **Branch:** `feat/11-ticket-do-gerenciador` · **Depende de:** 08; fase 1: 08, 09 · **Spec:** fase 2, §5.1 (porta de tarefas), §5.3 ("Para tarefas"), §5.4, §7 (Reservar e Editar), §11, §12 · **Tela:** alterada (`App-Reservar`, `App-Drawer-Editar`: busca de ticket)

Como pessoa da equipe, quero buscar o ticket no gerenciador de tarefas ao reservar ou editar um ambiente, para não digitar chave e título à mão e para o board mostrar título e status sempre atualizados.

## O que a história faz

1. **Busca de ticket** em Reservar e em Editar: o campo "Ticket" sugere tickets da conexão de tarefas do projeto enquanto a pessoa digita. Digitar continua possível; sem conexão de tarefas (ou plataforma sem adaptador), o campo é o de hoje.
2. **Ticket ligado:** escolher da lista liga o ticket ao gerenciador (origem `tracker`). Título e status ficam travados (vêm da plataforma); "Digitar à mão" desfaz a ligação e libera os campos (origem `manual`).
3. **Consulta periódica:** de tempos em tempos a API relê os tickets ligados dos ambientes ativos e atualiza título e status. Cada mudança grava um evento "Editado" com origem Tarefas.

## Decisões do usuário (2026-12-09)

1. **Ticket escolhido da lista fica travado.** Título e status vêm do gerenciador; "Digitar à mão" desfaz a ligação.
2. **Mudança percebida pela consulta entra no Histórico** como "Editado", origem `tracker`.
3. **Redesenhar o fundo de `App-Reservar`** com o drawer (pendência da 09); `App-Liberar` continua na pendência.
4. **Conferência ao vivo do Jira no fim**, antes do merge, com um site que o usuário providenciar (pendência da 08, movida para cá). A história é construída com a plataforma falsa.
5. **Sessão autônoma.**
6. **Busca pelo começo da chave ou de palavras** (decidido na conferência ao vivo): `KAN` acha os tickets do projeto KAN e `KAN-1` acha KAN-1, KAN-10…, como na caixa de busca do Jira. A busca da história 08 (`issuekey =` exato ou `text ~` por palavras inteiras) não achava nada nesses casos.

## Decisões técnicas

- **A API nunca confia no título e no status enviados para um ticket ligado.** Ao salvar com `linked: true`, ela lê o ticket na plataforma (fora da transação, com prazo curto). Encontrou: grava chave, título e status da plataforma. Não existe (`null`): recusa com erro no campo. Plataforma fora do ar ou recusando: **não bloqueia** (spec §12): grava ligado com o que veio da tela, e a consulta corrige depois.
- **Edição com o mesmo ticket já ligado** não chama a plataforma: mantém o título e o status gravados.
- **Sem "valor detectado" à parte para o ticket.** A spec §5.4 pede que o detectado nunca sobrescreva o manual e que a tela mostre os dois com "Restaurar". Aqui um ticket manual nunca é consultado, então nada é sobrescrito; "Restaurar" equivale a escolher o ticket de novo na busca. Não contradiz a spec; fica registrado.
- **Consulta periódica por projeto:** colunas `ticketsTriedAt`, `ticketsClaimUntil` e `ticketsError` no projeto, com a mesma reserva pela hora do banco da leitura de deploys (07). Chaves distintas dos ambientes ativos ligados, lidas com `getTicket`, três por vez, com prazo total. A gravação trava o projeto e só mexe no ambiente que continua ligado à mesma chave. Ticket que sumiu da plataforma (`null`) fica como está.
- **Versão do ambiente sobe** quando a consulta muda título ou status, como na história 10: quem está editando cai em conflito e recarrega, em vez de apagar o dado novo.
- **Variável `TRACKER_SYNC_INTERVAL_SECONDS`** (padrão 300; 0 desliga; mínimo 60).
- **Textos da plataforma** são aparados ao tamanho dos campos (título 200, status 40) e tratados como texto (spec §11).
- **Rota de busca** `GET /projects/:project/tickets?q=`: membro; `q` de 2 a 100 caracteres; até 20 resultados. Sem conexão de tarefas com adaptador: `{ available: false, tickets: [] }`. Falha da plataforma: `CONFLICT` com a mensagem de conexão já usada na lista de repositórios.
- **Combobox acessível** (padrão ARIA 1.2, lista com `aria-activedescendant`), com a aparência do Select aberto (`App-Select-Aberto`). Busca com espera de 300 ms depois da última tecla.
- **Esc com a lista aberta fecha só a lista** (decidido na implementação): o `Modal` e o `Drawer` ignoram o Esc quando o foco está num combobox expandido (`components/ui/popupEscape.ts`), porque o Radix ouve o Esc no documento antes do campo.
- **Foco:** escolher um ticket leva o foco a "Digitar à mão" (o campo some); "Digitar à mão" devolve o foco ao campo.
- **Busca no Jira em duas chamadas:** o autocompletar (`GET /issue/picker`, só leitura) sugere as chaves; `GET /search/jql` com `key in (...)` traz título e status, que o autocompletar não devolve. Sugestões sem repetir, no máximo 20, na ordem do Jira. Sem sugestão, não há segunda chamada; 400 na segunda (chave que sumiu no meio) vale como "nenhum resultado".
- **Log das falhas da plataforma** com o motivo e o status HTTP (`ProviderError` ganhou um detalhe opcional), nunca token nem dado do ticket: o log dizia só "ProviderError", o que não ajudou na conferência ao vivo.
- **`withTimeout`** passou para `common/with-timeout.ts`: havia duas cópias iguais e esta história precisaria de uma terceira.

## Critérios de aceite

- [x] Em Reservar e Editar, com conexão de tarefas, digitar 2 ou mais caracteres mostra os tickets da plataforma (chave em mono, título e status); ↑↓, Enter, Esc e Tab funcionam; estados buscando, nenhum resultado e falha.
- [x] Escolher um ticket preenche chave, título e status e os trava; "Digitar à mão" os libera.
- [x] Digitar a chave sem escolher continua valendo (ticket manual).
- [x] Sem conexão de tarefas, o campo é o de hoje.
- [x] A API lê o ticket ligado ao salvar; não confia no título enviado; ticket inexistente recusa com erro no campo; plataforma fora do ar não impede reservar nem editar.
- [x] A consulta periódica atualiza título e status dos tickets ligados, grava "Editado" com origem Tarefas, nunca mexe em ticket manual, reserva, bloqueio ou uso, e é segura com duas instâncias.
- [x] Busca e consulta filtradas pela equipe (teste de isolamento); token nunca em log, erro ou resposta.
- [x] `App-Reservar` refeita com o drawer ao fundo; telas novas da busca em `docs/design/screens/`.
- [x] Varredura de neutralidade verde.
- [x] Conferência ao vivo do Jira (`/myself`, `/issue/picker`, `/search/jql`, `/issue`, `/project/{chave}/statuses`) num site do usuário, antes do merge.
- [x] Portões verdes.

## Fora de escopo

Dev e QA vindos do responsável do ticket; webhooks; status que liberam o ambiente e liberação automática (12); indicador e erro de sync no board (13); listar status na tela de Regras (12).

## Plano de implementação

### Contrato (`packages/shared`)
1. `tracker.ts`: `ticketSearchQuerySchema` (`q` aparado, 2 a 100), `trackerTicketSchema` (`key`, `title`, `status`, `url`), `ticketSearchSchema` (`available`, `tickets`). Testes em `__tests__/tracker.test.ts`.
2. `reserveSchema` ganha `ticketLinked` (booleano, padrão falso); `editEnvironmentSchema.ticket` ganha `linked`. Testes nos arquivos de teste existentes.
   - Commit: `feat(shared): contrato da busca de ticket e ticket ligado`

### API
3. `ConnectionsService.openTrackerProvider` (como `openCodeProvider`) e `ProviderRegistry.readableTrackerProviderIds`. Teste de unidade do registro.
4. Módulo `tickets/`: `TicketsService.search` e `resolve` (busca e leitura com prazo, aparar textos); `TicketsController` na rota de busca. Integração `test/tickets.int-spec.ts` (sem conexão, falha da plataforma, isolamento entre equipes, `q` inválido).
5. Reserva e edição com ticket ligado (`environments.service.ts`): `resolve` antes da transação; origem `tracker`; erro no campo para ticket inexistente; queda da plataforma não bloqueia. Integração em `reservations.int-spec.ts` e `environment-edit.int-spec.ts`.
6. Migração das colunas `tickets_*` em `projects`; `TicketSyncService.readDue` e `TicketSyncScheduler`; `TRACKER_SYNC_INTERVAL_SECONDS` em `env.ts` e `.env.example`. Integração `test/ticket-sync.int-spec.ts` (atualiza e grava evento; não mexe em manual; ticket trocado no meio; reserva entre instâncias; plataforma fora do ar grava o motivo).
   - Plataforma falsa de tarefas ganha tickets configuráveis em `test/support/fake-providers.ts`.

### Design
7. `App-Reservar` refeita (drawer ao fundo, busca aberta); novas `App-Reservar-Busca-Vazia`, `App-Reservar-Busca-Falha`, `App-Reservar-Ticket-Ligado`, `App-Drawer-Editar-Ticket-Ligado`; `COMPONENTS.md` (TicketCombobox) e `SCREENS.md`.

### Web
8. `useTicketSearch` (React Query, espera de 300 ms) e `TicketField` em `src/components/env/` (combobox + estado ligado). Testes de comportamento.
9. `ReserveModal` e `EditForm` usam o `TicketField`. Testes de comportamento.
10. e2e: reservar escolhendo um ticket da busca, só com teclado, em 375px (respostas da plataforma interceptadas).

### Fim
11. Conferência ao vivo do Jira (parar e pedir o site ao usuário). Portões, revisor, PR. **Feito:** conferência no Jira do usuário (busca trocada para o autocompletar, decisão 6), `pnpm gates --all` verde, revisor APROVADO depois de três rodadas.
