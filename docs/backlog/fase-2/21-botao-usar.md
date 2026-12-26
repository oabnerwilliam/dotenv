# 21 — Botão "Usar" no modal do ambiente

**Estado:** concluída (2026-12-22) · **Branch:** `feat/f2-21-botao-usar` · **Depende de:** 09 e 10 da fase 1; **depois da 20** · **Spec:** fase 1, §7 · **Tela:** alterada (ações do modal do ambiente)

Decidido em 2026-12-09 (era a 20). Plano escrito em 2026-12-22.

Como pessoa da equipe, quero marcar um ambiente como "em uso" direto do modal do ambiente, inclusive o que eu reservei, para não passar por Liberar e perder ticket, Dev e QA.

> **Desde a [26](26-liga-desliga-das-automacoes.md):** o ticket pela branch na passagem para "em uso" respeita a opção do projeto. Com "Deploy marca o ambiente livre como em uso" desligado, o deploy não marca ambiente nenhum, com ou sem Dev.

## Direção

- Botão "Usar" nas ações do modal do ambiente para ambiente **livre** ou **reservado**.
- **Livre:** passa a "em uso" (atalho do que Editar já faz).
- **Reservado:** encerra a reserva e marca "em uso" numa só ação, mantendo ticket, Dev e QA, com evento no Histórico; só quem reservou ou um admin.
- Hoje não há caminho de reservado para em uso: editar o uso não muda o status exibido (a reserva vence) e Liberar zera o uso.
- **Regra nova (2026-12-09): não vai para "em uso" sem Dev**, por Editar e pelo "Usar". Ticket e QA continuam opcionais; a reserva não muda. A regra vai em `packages/shared`.

## Quem pode usar no reservado (usuário, 2026-12-11)

- **Quem reservou, o Dev e o QA** do ambiente (quem é as duas coisas conta uma vez só). Admin: confirmar no planejamento (hoje admin libera reserva de outra pessoa).
- Reconhecer o Dev e o QA exige saber que o membro logado é aquela pessoa, e hoje Dev e QA são texto livre. Depende da **identidade do membro nas plataformas** (`pendencias.md`). Se esta história vier antes, entra só "quem reservou" (e admin, se confirmado), e o Dev e o QA ficam anotados na pendência da identidade; se a identidade vier antes, entram aqui.
- O botão "Está em uso" do aviso de deploy em ambiente reservado ([25](25-deploy-em-ambiente-reservado.md)) é esta mesma ação.
- **Ticket pela branch na passagem:** ao passar de reservado para "em uso", o ticket é preenchido pelas branches atuais, se o ambiente ainda não tem um (`ticketParaPreencher`). Vale também para a 25.
- **Exceção à regra "em uso exige Dev" na passagem de reservado para "em uso"** (2026-12-11): com o Dev vazio, o responsável do ticket é buscado na hora no gerenciador; se não vier, passa sem Dev. Detalhes na [25](25-deploy-em-ambiente-reservado.md), decisão 8.


## Decisões do planejamento (usuário, 2026-12-22)

1. **Ação própria** `POST environments/:env/use`, ao lado de Reservar e Liberar (não reaproveita o Editar). A 25 usa a mesma ação.
2. **Dev no "Usar" de ambiente reservado: exigir o Dev.** Sem Dev, a ação é recusada com erro no modal. A exceção da 25 (buscar o responsável na hora; passar sem Dev) **fica na 25**, que então afrouxa a regra para esse caso.
3. **Regra "em uso exige Dev" no Editar: só ao virar "em uso"** (livre → em uso). Quem edita um ambiente que já estava em uso sem Dev (por exemplo, marcado por deploy) salva normalmente.
4. **Quem pode usar:** livre, qualquer membro; reservado, **quem reservou ou admin** (mesma regra do `canRelease`). Dev e QA do ambiente entram na 27 (identidade). O admin pode usar no reservado, como já pode liberar (aprovado com o plano).

## Plano

Escolhas do planejamento (aprovadas com o plano): o botão é um clique direto, sem modal de confirmação (não apaga nada: ticket, Dev e QA ficam); o erro aparece no próprio modal do ambiente; o botão não aparece em ambiente bloqueado nem em ambiente já "em uso".

**`packages/shared`**
- `useSchema` (corpo do `POST …/use`): `version` e `expectedReservationId` (a reserva que a pessoa viu; `null` no livre), como o `releaseSchema`. Sem nota.
- `canUse(environment, member)`: livre → qualquer membro; reservado → quem reservou ou admin; em uso e bloqueado → não.
- `USE_NEEDS_DEV`: mensagem única ("Informe o Dev antes de marcar o ambiente em uso.") e a regra `devRequiredForUse(usageBefore, usageAfter, dev)` usada pelo Editar e pelo "Usar". Fica também a mensagem de recusa por permissão.
- Evento novo `used` (`kind`: `free` | `reservation`) em `events.ts` e `eventTypeSchema`.
- `editEnvironmentSchema` não muda de forma; a regra do Dev entra na API (precisa do uso anterior) e no formulário.

**API**
- Migração: valor `used` em `event_type` e em `reservation_end_reason` (`ALTER TYPE … ADD VALUE`). Atualizar os dois comentários do `schema.prisma`. Tabelas não mudam, então o RLS não muda.
- `EnvironmentsService.use()`, na mesma forma do `release`, dentro de `write` (trava do projeto):
  1. `loadView`; bloqueado, já em uso, `version` ou `expectedReservationId` diferentes → `STATE_CHANGED`; `!canUse` → `FORBIDDEN`; sem Dev (campo vazio) → `VALIDATION` em `devName`.
  2. Reservado: encerra a reserva com `endReason: 'used'` (`updateMany` com `endedAt: null`; `count === 0` → `STATE_CHANGED`).
  3. Ambiente: `usage: 'in_use'`, `usageSince: now`, `usageOrigin: 'manual'`, `version + 1`. Ticket, Dev e QA ficam.
  4. Ticket pelas branches atuais, se o ambiente ainda não tem um (`ticketParaPreencher`, de `ticket-from-deploy.ts`), dentro da transação e sem consulta externa; só a chave, como o deploy faz hoje (conferir no código a mesma origem `tracker`/`manual` usada ali).
  5. Evento `used` no Histórico.
- `EnvironmentsController`: rota `@Post(':env/use')`, `@HttpCode(200)`, `ZodValidationPipe(useSchema)`.
- `editDetails`: antes de gravar, recusa `usage` livre → em uso sem Dev (`VALIDATION`, `devName`). Quem já estava em uso salva.
- **Deploy que marca "em uso" (chore 12) não olha o Dev e continua assim** (escolha do planejamento: a automação nunca é bloqueada; o Dev vem pelo ticket, história 20). Registrar a decisão em `pendencias.md` só se aparecer problema real.

**Front (`apps/web`)**
- Hook `useUseEnvironment` (React Query, igual ao de liberar) e botão "Usar" nas ações do modal, ao lado de Reservar e Liberar: aparece se `canUse`. Estados: enviando (desativado, "Marcando…"), falha (mensagem no modal, foco nela) e `STATE_CHANGED` (a tela se atualiza, como no Liberar).
- O formulário do Editar mostra o erro do Dev no campo quando o uso passa de livre a em uso sem Dev (mesma regra compartilhada, antes de enviar).
- Histórico: texto do evento `used` em `eventText.tsx` ("Marcou como em uso" e, quando era reserva, "…encerrando a reserva").
- Tela: ação a mais num modal existente, só com componentes e tokens existentes. Atualizar o HTML do modal em `docs/design/screens/` (botão, estados enviando e erro; desktop e 375px).

**Testes (TDD, sempre primeiro)**
- Shared: `canUse` (livre, reservado por mim, por outro, admin, em uso, bloqueado); `devRequiredForUse`; schema do `use`; evento `used`.
- API (`apps/api/test/`, junto de `reservations.int-spec.ts`): livre → em uso; reservado por mim → em uso com ticket, Dev e QA mantidos, reserva encerrada (`used`) e evento; reservado por outro → `FORBIDDEN`; admin passa; sem Dev → `VALIDATION` e nada muda; `version` velha, reserva trocada e bloqueado → `STATE_CHANGED`; ticket preenchido pela branch só se estava vazio; duas chamadas ao mesmo tempo, uma passa e a outra recebe `STATE_CHANGED`; outra equipe não vê nem usa (isolamento); Editar livre → em uso sem Dev recusado, e em uso sem Dev editando o QA salva.
- Web: o botão aparece/some conforme o status e a pessoa; clique chama a API; erro de Dev aparece no modal; enviando desativa; Editar mostra o erro no campo do Dev.
- E2E (`e2e/`): reservar → "Usar" com Dev → ambiente "em uso" com o Histórico certo.

**Fora desta história:** exceção do Dev na passagem de reservado (25), Dev e QA reconhecidos pela identidade (27), aviso de deploy em reservado (25), mudança no status automático por deploy.

**Spec:** acrescentar em fase 1 §7 a ação "Usar" e a regra "em uso exige Dev" (livre → em uso), e atualizar a tabela de ações por status (reservado e livre ganham "Usar").

## Entregue (2026-12-22)

- [x] `packages/shared`: `useSchema`, `canUse`, `needsDevToUse`, `USE_NEEDS_DEV`, `USE_FORBIDDEN`, evento `used` e o rótulo "Uso" do filtro do Histórico.
- [x] API: migração `20261222140000_botao_usar` (valor `used` em `event_type` e `reservation_end_reason`), `EnvironmentsService.use()`, rota `POST …/use`, `TicketsService.followsTracker` e a regra do Dev no `editDetails`. Testes: `apps/api/test/use-environment.int-spec.ts` e quatro casos novos em `environment-edit.int-spec.ts`.
- [x] Front: `UseButton` (clique direto, erro no modal, sem clique duplo), `useUse`, ligação em `EnvActions` e `EnvModal`, texto do evento no Histórico. Testes: `use.test.tsx`, `eventText.test.tsx` e um caso em `EditForm.test.tsx` (o erro do Dev no campo, que já funcionava por `applyApiErrors`).
- [x] e2e: `e2e/reservations.spec.ts` (sem Dev recusa; com Dev encerra a reserva e mantém ticket, Dev e QA).
- [x] Design: botão em `App-Ambiente-Livre` e `App-Ambiente-Reservado`, tela nova `App-Ambiente-Usar-Sem-Dev`, `SCREENS.md`. Spec da fase 1, §7: ação "Usar" e regra "em uso exige Dev".
- [x] Testes antigos ajustados: `blocks.int-spec.ts` e `ticket-link.int-spec.ts` passavam livre para "em uso" sem Dev e ganharam um Dev (os testes são sobre outra coisa).

**Revisão (2026-12-22, aprovada, sem bloqueante) e destino de cada sugestão:**
- Corrigido no PR: a checagem do Dev no Editar **antes de enviar** (resolvedor em `useEditSession.ts`, que usa `needsDevToUse`; a API repete a conferência); o e2e agora confere o Histórico ("Marcado em uso … reserva encerrada"); testes do ticket pelas branches com o gerenciador ligado (origem `tracker` e `ticketsTriedAt` zerado) e sem ele (`ticket-link.int-spec.ts`); teste da reserva vencida (409); o 409 não mostra o erro do botão.
- Registrado em [`pendencias.md`](../pendencias.md): o ticket preenchido pelas branches não deixa rastro no Histórico (decisão de produto).
- Descartado: o botão não troca o rótulo para "Marcando…" nem leva o foco ao alerta (segue o padrão do `UnblockButton`, que é o do app); `findOwned` roda duas vezes em `use()` e `followsTracker` é lido antes da trava (mesmo desenho do `ticketToSave`, sem efeito prático); teste de isolamento com reserva da outra equipe (o 404 e "nada mudou" já provam o filtro por equipe); "Usar" num reservado que já tem `usage: 'in_use'` refaz `usageSince` e exige Dev (coerente com a decisão 2).

Para a [25](25-deploy-em-ambiente-reservado.md): o "Usar" sai **exigindo Dev também no reservado**; a exceção (buscar o responsável na hora e passar sem Dev) é dela e deve mudar `use()` e o texto do erro. Para a [27](27-identidade-e-atribuir-a-mim.md): o Dev e o QA do ambiente ainda não podem usar o reservado; `canUse` em `packages/shared/src/use-environment.ts` é o ponto a ampliar. O status automático (deploy que marca "em uso") continua sem olhar o Dev.

## Vindo da história 12 (2026-12-10)

- O **status automático** (deploy de branch fora da base marca ambiente livre como "em uso", [chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md)) não olha o Dev: hoje marca "em uso" sem Dev. Com a regra nova, decidir o que o deploy faz com ambiente sem Dev (marcar mesmo assim, ou só avisar) e ajustar `deployMarcaEmUso` em `packages/shared/src/auto-rules.ts`. A história 20 já preenche o Dev pelo ticket, o que ajuda quando há ticket.
