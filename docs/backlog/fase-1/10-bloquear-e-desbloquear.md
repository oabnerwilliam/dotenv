# 10 — Bloquear e desbloquear

**Estado:** concluída · **Depende de:** 09 · **Spec:** §7 · **Telas:** `App-Bloquear`, `App-Drawer-Bloqueado`

Como membro, quero sinalizar que um ambiente não pode ser usado e por quê.

## Critérios de aceite
- [x] Bloquear a partir de livre, reservado ou em uso.
- [x] Motivo: Migração de banco, Deploy quebrado, Manutenção de infra, Outro.
- [x] Descrição obrigatória, exibida no card; previsão opcional e informativa.
- [x] No máximo um bloqueio aberto por ambiente, garantido no banco.
- [x] Bloqueado oferece só Desbloquear e Editar; a API recusa reservar e liberar.
- [x] Desbloquear volta ao status por baixo; reserva ainda válida continua.
- [x] Reserva que vence durante o bloqueio é encerrada normalmente.
- [x] Bloqueio e desbloqueio vão para o histórico.

## Fora de escopo
Notificações, desbloqueio automático.

## Plano de implementação

### Contratos (`shared/src/block.ts`)
```ts
blockReasonSchema = 'db_migration'|'broken_deploy'|'infra'|'other'
BLOCK_REASON_LABEL   // Migração de banco, Deploy quebrado, Manutenção de infra, Outro
blockSchema = { reason, description: 1..280 (aparada), forecast: datetime|null }
unblockSchema = { expectedBlockId: uuid }
// eventData: blocked {reason, description} · unblocked {}
```

### Tarefa 1 — API [back]
**Modelo:** `Block(id, environmentId, userId, reason, description, forecast?, createdAt, endedAt?, endedById?)` com índice único parcial `(environment_id) WHERE ended_at IS NULL`.
**Rotas:** `POST …/environments/:env/block` e `…/unblock`; qualquer membro.
- [x] int-spec: bloquear a partir de livre, reservado e em uso; segundo bloqueio e corrida → 409 `STATE_CHANGED`; reservar e liberar bloqueado → 409; desbloquear volta a reservado quando a reserva vale e a livre quando venceu durante o bloqueio; `expectedBlockId` antigo → 409; descrição só com espaços → 400; arquivar bloqueado → 409; isolamento → 404.
- [x] Registrado na 06 (D1): a recusa de arquivar entra em `EnvironmentsService.assertCanArchive(tx, environmentId)`, e bloquear roda dentro de `lockProject`, para não haver corrida com o arquivamento. A tela de recusa já existe.
- [x] Preencher `block` em `toView`.
- [x] Commit `feat(api): bloquear e desbloquear`.

### Tarefa 2 — Interface [designer, depois front]
**Arquivos:** `App-Bloquear` adaptada (sem avisar pessoas); `src/features/actions/BlockModal.tsx`; botões do drawer conforme a tabela da spec §7; parâmetro `?acao=bloquear` (estende o `acaoParser`); formulário com React Hook Form
- [x] Testes: ações por status exatamente como a tabela (um teste parametrizado nos quatro); descrição obrigatória com erro no campo; o card mostra `! <descrição>`; desbloquear em um clique, sem enviar duas vezes.
- [x] e2e: reservar → bloquear → desbloquear → continua reservado.
- [x] Registrado na história 07: `App-Bloquear` ainda mostra o board antigo ao fundo; adaptar.
- [x] Registrado na homologação da 07: o drawer de ambiente bloqueado (aviso, "Bloqueado por", "Desde", "Previsão") só foi visto em testes. Homologar no app com um bloqueio de verdade.
- [x] Commit `feat(web): bloqueio de ambiente`.

## Decisões e desvios na implementação (2026-12-07)
- `block` e `unblock` **não mudam a `version`** do ambiente: nenhum dado editável muda, e a reserva e o uso ficam por baixo como estavam. O bloqueio tem identificador próprio (`expectedBlockId`) para a conferência.
- Liberar com o ambiente bloqueado responde 409 `STATE_CHANGED` **antes** de qualquer outra conferência (sem isso, uma reserva por baixo daria 403 para quem não pode liberar).
- A reserva que vence durante o bloqueio é encerrada na leitura seguinte, com o evento `expired` datado no vencimento; o status continua `bloqueado`, e ao desbloquear o ambiente volta a livre. O ticket, o Dev e o QA da reserva vencida são limpos nesse momento, como em qualquer expiração.
- "Desde" de um ambiente bloqueado é o instante do bloqueio; ao desbloquear volta a valer o do status por baixo (reserva ou uso).
- Editar continua valendo com o ambiente bloqueado (altera só o uso que fica por baixo).
- O drawer segue a ordem do `COMPONENTS.md`: Reservar/Liberar/Desbloquear, Editar, Bloquear (com o ícone de cadeado). Desbloquear é um clique, sem modal, com o foco indo ao "Editar" quando o botão some.
- A previsão é um campo `datetime-local` (horário local), enviada em ISO UTC. Previsão no passado é aceita: é só informativa.
- O motivo no board (`block.reason`) passou de texto livre para o enum `blockReasonSchema`; o drawer mostra o rótulo na linha "Motivo".
- `App-Bloquear` foi refeita com o drawer de um ambiente em uso ao fundo e sem "Avisar quem está usando" (screenshots em `test-results/homologacao/10-*.png`). O bloqueio foi visto no app de verdade (desktop e 375px, só teclado, texto longo, clique duplo, recarregar, link direto com o ambiente já bloqueado).
