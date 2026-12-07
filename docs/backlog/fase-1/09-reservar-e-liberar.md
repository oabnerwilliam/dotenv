# 09 — Reservar e liberar

**Estado:** concluída · **Depende de:** 08 · **Spec:** §7 · **Telas:** `App-Reservar`, `App-Liberar`, `App-Drawer-Reservado`

Como membro, quero reservar um ambiente e devolvê-lo quando terminar.

## Critérios de aceite
- [x] Reservar só em ambiente livre, pelo card ou pelo drawer.
- [x] Prazos: 4 horas, 24 horas, 3 dias, até liberar; o padrão vem das Configurações.
- [x] Ticket e nota opcionais; o ticket informado passa a ser o do ambiente.
- [x] Duas reservas simultâneas: o banco aceita uma; a outra recebe erro claro e a tela atualiza.
- [x] Reserva vencida é encerrada na leitura ou na ação seguinte, com um único evento datado no vencimento.
- [x] Liberar reserva: só quem reservou ou admin (403 para os demais, botão escondido).
- [x] Liberar uso manual: qualquer membro.
- [x] Liberar volta a livre, limpa ticket, Dev e QA e mantém as branches; nota opcional.
- [x] Liberar algo já vencido ou liberado atualiza a tela com mensagem clara.
- [x] Reserva, liberação e expiração vão para o histórico.

## Notas técnicas
- Índice único parcial para uma reserva aberta por ambiente. Relógio injetável para testar prazos.

## Fora de escopo
Notificações, fila de espera.

## Plano de implementação

### Contratos (`shared/src/reservation.ts`; `Duration` já existe em `duration.ts`)
```ts
// Duration = 'H4'|'D1'|'D3'|'UNTIL_RELEASED'
expiresAtFor(duration: Duration, now: Date): Date | null        // 4h, 24h, 72h, null
reserveSchema = { duration, ticketKey: ≤40|null, ticketTitle: ≤200|null, note: ≤500|null }
releaseSchema = { expectedReservationId: uuid|null, version: int, note: ≤500|null }
canRelease(env: EnvironmentView, member: { userId: string; role: Role }): boolean
// eventData: reserved {expiresAt, ticketKey, note} · released {kind:'reservation'|'usage', note} · expired {reservedById, reservedByName}
```

### Tarefa 1 — Regras puras [back]
- [x] Testes: cada prazo; `canRelease`: quem reservou e admin liberam a reserva; outro membro não; uso manual qualquer um; livre e bloqueado → `false`.
- [x] Commit `feat(shared): regras de reserva`.

### Tarefa 2 — Schema e expiração [back]
**Modelo:** `Reservation(id, environmentId, userId, expiresAt?, note?, createdAt, endedAt?, endedById?, endReason 'released'|'expired'?)` com índice único parcial `(environment_id) WHERE ended_at IS NULL`.
**Produz:** `ExpirationService.expireDue({ projectId, environmentId? }): Promise<void>`: uma transação por reserva, com `updateMany where {id, endedAt: null, expiresAt <= now}`; só quem de fato atualizou limpa ticket, Dev e QA, põe `usage free`, incrementa `version` e grava `expired` com `occurredAt = expiresAt` e `dedupeKey expire:<id>`.
- [x] int-spec com `Clock` falso: vence no instante exato; chamadas concorrentes geram um evento; limpa os campos e mantém as branches.
- [x] Chamar `expireDue` no board e antes de editar, reservar, liberar e arquivar (a lista de ambientes não devolve status, então não precisa).
- [x] Commit `feat(api): expiração de reservas`.

### Tarefa 3 — Reservar e liberar [back]
**Rotas:** `POST /projects/:project/environments/:env/reservation` e `…/release`.
**Reservar:** exige status `livre`, senão 409 `STATE_CHANGED`; violação do índice único → o mesmo 409; grava o ticket, se informado, e incrementa a versão.
**Liberar:** `expectedReservationId` e `version` precisam bater com o atual, senão 409 `STATE_CHANGED`; reserva de outra pessoa sem ser admin → 403; bloqueado → 409.
- [x] int-spec: os caminhos acima; 10 reservas paralelas → exatamente 1 sucesso; liberar após vencer → 409 sem evento duplicado; arquivar com reserva aberta → 409 (`assertCanArchive`); isolamento → 404.
- [x] Registrado na 06 (D1): a recusa de arquivar entra em `EnvironmentsService.assertCanArchive(tx, environmentId)`, e reservar roda dentro de `lockProject`, para não haver corrida com o arquivamento. A tela de recusa já existe.
- [x] Preencher `reservation` em `toView`.
- [x] Commit `feat(api): reservar e liberar ambientes`.

### Tarefa 4 — Modais [designer, depois front]
**Arquivos:** telas `App-Reservar` e `App-Liberar` adaptadas; `src/features/actions/{ReserveModal,ReleaseModal}.tsx`, `useEnvironmentAction.ts`; parâmetro `?acao=reservar|liberar` (estende o `acaoParser`); formulários com React Hook Form
**Produz:** `useEnvironmentAction(mutation)`: no sucesso invalida board e histórico e fecha; em `STATE_CHANGED` invalida, fecha e anuncia "O ambiente mudou enquanto você decidia" numa região `role="status"`.
- [x] Testes: o prazo padrão vem das regras; "no seu nome até …" calculado; Liberar escondido quando `canRelease` é falso; clique duplo envia uma vez; o drawer mostra quem reservou e o prazo.
- [x] e2e: reservar pelo card e liberar pelo drawer; outro membro não vê Liberar.
- [x] Registrado na história 07: `App-Reservar` e `App-Liberar` ainda mostram o board antigo ao fundo; adaptar.
- [x] Registrado na homologação da 07: o drawer de ambiente reservado (linhas "Reserva" e "Nota da reserva") só foi visto em testes. Homologar no app com uma reserva de verdade.
- [x] Commit `feat(web): modais de reservar e liberar`.

## Decisões e desvios na implementação (2026-12-07)
- O código de erro é `STATE_CHANGED` (já existia, separado do `VERSION_CONFLICT` da edição).
- A expiração roda **fora** da transação da ação (em `write`) e de novo dentro, com o projeto travado: se a ação for recusada com 409, o encerramento da reserva vencida e o evento continuam gravados.
- `expireDue` roda no board e antes de editar, reservar, liberar e arquivar. A lista de ambientes (`GET environments`) não devolve status, então não a chama.
- "Bloqueado → 409" ao liberar não foi testado: o modelo de bloqueio nasce na história 10, que deve cobrir a recusa (liberar e reservar com bloqueio aberto) e o `assertCanArchive`.
- Reservar não preenche o Dev; o ticket e o título são dois campos (a chave e o título, como no formulário de editar).
- O botão "Reservar" do card leva ao drawer do ambiente com `?acao=reservar`; o modal abre por cima do drawer (e o foco volta ao "Fechar painel" se o botão que o abriu sair da tela).
- "Outro membro não vê Liberar" está nos testes de interface (papel `member`); o e2e cobre só a dona, porque ainda não há um e2e com duas contas.
- Telas `App-Reservar` e `App-Liberar`: campos adaptados (título do ticket, sem "Avisar", sem busca no Jira). O fundo ainda é o board antigo (registrado em `pendencias.md`).
- O drawer reservado foi visto no app (desktop e 375px) com uma reserva real: screenshots em `test-results/homologacao/09-*.png`.
