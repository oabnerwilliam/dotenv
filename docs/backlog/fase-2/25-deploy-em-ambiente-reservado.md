# 25 — Deploy em ambiente reservado vira aviso

**Estado:** concluída (2026-12-23, [PR #145](https://github.com/oabnerwilliam/dotenv/pull/145)) · **Branch:** `feat/f2-25-deploy-em-ambiente-reservado` · **Depende de:** 21 (ação "Usar", concluída), chore 07 (concluída) · **Spec:** fase 1, §7 ("Expiração" e "Usar"); fase 2, §8 ("Status automático") · **Tela:** alterada (card do board e modal do ambiente) · **Decidido em 2026-12-11** (plano em 2026-12-23)

Como pessoa da equipe, quero que um deploy num ambiente reservado não mude o ambiente por conta própria, mas me avise, para eu dizer se foi engano ou se o ambiente já está em uso, sem digitar tudo de novo.

> **Desde a [26](26-liga-desliga-das-automacoes.md):** o ticket pela branch (no "Usar" e no vencimento) respeita "Preencher o ticket pela branch"; o responsável buscado na hora respeita "Dev acompanha o responsável" e, desligada, só fica como detectado, com "Restaurar".

## O problema

Hoje, um deploy num ambiente reservado atualiza branches e datas (certo), não muda o status (certo), mas **preenche o ticket pela branch** e a consulta ao gerenciador traz título, status e Dev, sem ninguém confirmar. E, quando a reserva vence, o ambiente volta a **livre** e perde ticket, Dev e QA, mesmo com a branch rodando.

## Decisões (usuário, 2026-12-11)

1. **A reserva continua blindando o status.** Deploy num ambiente reservado não o passa a "em uso".
2. **Aviso no ambiente.** Com deploy feito depois do início da reserva, o card do board e o modal do ambiente mostram um aviso com ícone, cor de aviso e texto: "Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?".
3. **Ações do aviso:** "Está em uso" (a ação "Usar" da [21](21-botao-usar.md): encerra a reserva e marca "em uso", mantendo ticket, Dev e QA) e "Foi engano" (dispensa o aviso; um deploy novo o traz de volta). Quem pode: o mesmo da 21.
4. **O ticket pela branch para enquanto o ambiente está reservado.** O deploy só muda branches e datas. A consulta ao gerenciador de um ticket que quem reservou informou continua.
5. **Vencimento com aviso sem resposta:** o ambiente fica **"em uso"**, com ticket, Dev e QA mantidos. Sem deploy, ou com o aviso dispensado e sem deploy novo, o vencimento segue como hoje.
6. "Liberar" à mão continua igual (livre, limpa tudo).
7. **Ticket na passagem de reservado para "em uso"** (aviso, "Usar" ou vencimento): preenchido pelas branches atuais, se o ambiente não tem um (`ticketParaPreencher`).
8. **Dev na passagem de reservado para "em uso":** "em uso exige Dev" é afrouxada. Com o Dev vazio, o responsável do ticket é buscado no gerenciador e vira o Dev (origem tarefas). Sem resposta, passa **sem Dev**. Na implementação (usuário, 2026-12-23): se o ticket não segue o gerenciador (digitado à mão), o responsável entra como Dev **manual**, porque ninguém o atualizaria.
9. **O aviso só aparece quando o status exibido é reservado.** Bloqueado com reserva por baixo não mostra o aviso.

### No planejamento (usuário, 2026-12-23)

10. **Branch base não conta.** Só deploy de branch fora da base do serviço acende o aviso e faz o vencimento virar "em uso" (mesma regra da [chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md)).
11. **No vencimento o Dev não é buscado na hora** (ajusta a decisão 8 para este caso): a leitura do board não espera a plataforma; a consulta periódica preenche depois. Ticket digitado à mão, sem ligação, fica sem Dev.
12. **Histórico:** "Foi engano" grava um evento com o autor, e o ticket preenchido pelas branches aparece no evento de uso ou de expiração (era pendência da 21).
13. **Botões só no modal.** O card mostra o texto do aviso; o clique nele abre o modal.

### Escolhas do plano (conferir na aprovação)

- Reserva que vence com o ambiente **bloqueado** e deploy sem resposta por baixo: também vira "em uso" por baixo (a regra olha o deploy, não o que está na tela).
- O Dev buscado no "Usar" entra no Histórico como hoje entra o Dev vindo do gerenciador: um evento "Editado", origem Tarefas.
- A dispensa guarda a **hora do deploy que a pessoa viu**, não a hora do clique: um deploy lido com atraso continua aparecendo.
- "Foi engano" não pede confirmação (nada é apagado).

**Limites conhecidos** (casos raros, sem tratamento):
- Deploy feito nos últimos minutos da reserva e lido pela consulta periódica **depois** de o board já ter encerrado a reserva: não gera aviso nem "em uso".
- Aviso do pipeline sem `deployedAt` é arredondado para o minuto: deploy no mesmo minuto em que a reserva começou não gera aviso.

**Falha atual corrigida junto:** um deploy que chega depois de a reserva vencer, antes de alguém abrir o board, marca o ambiente "em uso" e a leitura seguinte apaga ticket, Dev, QA e o uso. A aplicação dos deploys passa a encerrar a reserva vencida antes de marcar o uso.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"); o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** avisar de deploy em ambiente reservado, deixar a pessoa responder e não perder os dados quando a reserva vence.

**Arquitetura:** o aviso é calculado a cada leitura (como a consistência) a partir do `detected` de cada serviço; só a dispensa é gravada, numa coluna da reserva. O vencimento usa a mesma regra para escolher entre "livre" e "em uso".

**Tecnologias:** Prisma (migração), NestJS, Zod, React, React Query, Vitest, Jest, Playwright.

### Restrições globais

- Texto do aviso, exato: "Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?". Botões: "Está em uso" e "Foi engano".
- Cor de aviso do app: tokens `bloqueado`, com `TriangleAlert` `aria-hidden`. Nenhum token novo; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.
- Nenhuma tabela nova (o RLS de `reservations` já vale). O `teamId` vem só do `@CurrentMember()`.
- Quem responde ao aviso: quem reservou ou admin (`canUse`).

### Foco da revisão

1. Reserva vencida e ainda não encerrada quando o deploy chega: o ambiente fica "em uso" e não é apagado depois (tarefa 3).
2. Deploy da base por cima de um deploy de feature no mesmo serviço: o aviso some; em outro serviço, continua (tarefa 1).
3. "Foi engano" com um deploy mais novo que a tela ainda não mostrou: `STATE_CHANGED`, e o aviso continua (tarefa 2).
4. Gerenciador fora do ar ao marcar "Está em uso": passa sem Dev, sem erro (tarefa 4).
5. Bloqueado com reserva por baixo: sem aviso e sem ticket pela branch; ao desbloquear, o aviso aparece (tarefas 2 e 3).

### Tarefa 1 — Regra pura

**Arquivos:** criar `packages/shared/src/reserved-deploy.ts` e `packages/shared/src/__tests__/reserved-deploy.test.ts`; exportar em `index.ts`.

**Produz:**

```ts
export interface ServiceWithDetected {
  baseBranch: string;
  detected: { branch: string; deployedAt: string; origin: 'pipeline' | 'code' } | null;
}
/** O deploy mais novo, fora da base do serviço, dentro da janela (limites excluídos); senão, `null`. */
export function deployDuringReservation(
  services: readonly ServiceWithDetected[],
  window: { reservedAt: Date; dismissedAt: Date | null; expiresAt: Date | null },
): { deployedAt: string; origin: 'pipeline' | 'code' } | null;

export const dismissDeployNoticeSchema; // { expectedReservationId: guid, deployAt: iso datetime }
export const DISMISS_FORBIDDEN = 'Só quem reservou ou um admin pode dispensar este aviso.';
```

- [x] Testes (falhando): deploy de feature depois de `reservedAt` → devolve data e origem; antes ou no mesmo instante → `null`; branch igual à base → `null`; feature em `ui` e base em `server` → devolve o de `ui`; dois de feature → o mais novo; `dismissedAt` igual ao deploy → `null`, deploy depois dele → devolve; deploy no `expiresAt` ou depois → `null`; `expiresAt: null` não limita; sem `detected` → `null`.
- [x] Implementar, rodar `pnpm --filter @env/shared test reserved-deploy` (PASS).
- [x] Commit: `feat(shared): regra do deploy em ambiente reservado`

### Tarefa 2 — Aviso na leitura e "Foi engano"

**Arquivos:**
- Migração `apps/api/prisma/migrations/20261223120000_deploy_em_reservado/migration.sql` e `schema.prisma`: `Reservation.deployNoticeDismissedAt` (`deploy_notice_dismissed_at timestamptz(3)`, nulo) e `deploy_notice_dismissed` em `EventType`.
- `packages/shared`: `board.ts` (`reservedDeployAt: dateTimeSchema.nullable()`), `events.ts` (tipo `deploy_notice_dismissed`, sem dados), `history.ts` (rótulo "Aviso dispensado").
- API: `environment-view.ts`, `environments.service.ts` (`dismissDeployNotice`), `environments.controller.ts` (`@Post(':env/deploy-notice/dismiss')`, `@HttpCode(200)`).
- Web (só para compilar e mostrar o Histórico): `test/board.ts`, `pages/dev/Vitrine.tsx`, `features/history/eventText.tsx`.
- Testes: criar `apps/api/test/reserved-deploy.int-spec.ts` (montagem como `use-environment.int-spec.ts`).

**Contrato:** `reservedDeployAt` = `deployDuringReservation(...)?.deployedAt` só com status exibido `reservado`; senão `null`. `dismissDeployNotice`, dentro de `write`, nesta ordem: status diferente de `reservado`, sem aviso, outra reserva ou `deployAt` diferente do atual → `STATE_CHANGED`; `!canUse` → `FORBIDDEN` (`DISMISS_FORBIDDEN`); grava `deployNoticeDismissedAt = deployAt` e o evento, sem subir a `version`.

- [x] Testes (falhando): deploy em reservado → `reservedDeployAt` com a data, status `reservado`; deploy anterior à reserva → `null`; dispensa por quem reservou e por admin → `null` + evento com autor; deploy novo → volta; outro membro → 403 e nada muda; `deployAt` velho → 409 `STATE_CHANGED`; bloqueado → `null` e, desbloqueado, volta; ambiente de outra equipe → 404.
- [x] `eventText.test.tsx`: `deploy_notice_dismissed` → "Aviso de deploy dispensado por Ana".
- [x] Implementar; `pnpm db:migrate` local; testes em PASS; `pnpm typecheck`.
- [x] Commit: `feat(api): aviso de deploy em ambiente reservado e dispensa`

### Tarefa 3 — Ticket e vencimento

**Arquivos:**
- Criar `apps/api/src/environments/expiration.module.ts` (importa `EventsModule` e `AdaptersModule`; exporta `ExpirationService`); `environments.module.ts` o importa e reexporta; `observations.module.ts` o importa.
- Criar `apps/api/src/environments/branch-ticket.ts`.
- Alterar `expiration.service.ts`, `pipeline-notice/observation-applier.ts`, `packages/shared/src/events.ts`, `eventText.tsx`.
- Testes: `apps/api/test/expiration.int-spec.ts` e `reserved-deploy.int-spec.ts`.

**Produz:**

```ts
// branch-ticket.ts — usado aqui e no `use()`
export function ticketFromBranches(
  ticket: { key: string | null; title: string | null; status: string | null },
  services: { name: string; branch: string | null; baseBranch: string }[], // já na ordem
  ticketRegex: string,
): string | null;
// events.ts: campos opcionais (eventos antigos não os têm)
// used:    { kind, ticketKey?: string }
// expired: { reservedById, reservedByName, outcome?: 'free' | 'in_use', ticketKey?: string }
```

**Regras:**
- `fillTickets` ignora ambiente com reserva aberta (`reservations: { none: { endedAt: null } }`), bloqueado ou não.
- `ObservationApplier.apply` chama `expiration.expireDueIn(tx, { projectId }, rodada)` **antes de gravar os serviços**: o vencimento aplica por cima do gravado só os deploys da rodada anteriores ao prazo. (Corrigido na revisão: chamado depois de gravar, um deploy posterior ao prazo apagava o que foi feito durante a reserva, porque cada serviço guarda só o último.)
- `ExpirationService.expire`: com `deployDuringReservation` (janela da reserva) → `usage: 'in_use'`, `usageSince: expiresAt`, `usageOrigin` do deploy, `version + 1`, ticket das branches se vazio (origem `tracker` com o gerenciador ligado, senão a do deploy; zera `ticketsTriedAt`), Dev e QA intocados. Senão, `releasedColumns` como hoje. O evento `expired` leva `outcome` e `ticketKey`.
- `expireDue` passa a travar o projeto (`lockProject`) em cada transação.

- [x] Testes (falhando): deploy em reservado → branches e datas mudam, `ticket` continua `null`; vencimento com aviso pendente → "em uso", ticket das branches, Dev e QA mantidos, evento `outcome: 'in_use'`; dispensado sem deploy novo, sem deploy, ou só deploy da base → livre e limpo (`outcome: 'free'`); ticket já informado não é trocado; gerenciador ligado → origem `tracker` e `ticketsTriedAt` nulo; bloqueado → `usage: 'in_use'` por baixo; **deploy depois do vencimento com a reserva ainda aberta no banco → "em uso" e continua assim na leitura seguinte**; deploy antes do vencimento, aplicado depois do prazo → "em uso".
- [x] `eventText.test.tsx`: `expired` com `outcome: 'in_use'` e ticket → "Reserva expirada · era de Ana · ambiente ficou em uso · ACME-2"; sem os campos, o texto de hoje.
- [x] Implementar; rodar `reserved-deploy`, `expiration`, `deploy-reader`, `pipeline-notice`, `history` e `board-perf` (PASS).
- [x] Commit: `feat(api): reserva vencida com deploy sem resposta fica em uso`

### Tarefa 4 — "Usar" num reservado sem Dev

**Arquivos:** `tickets/tickets.service.ts`, `tickets/ticket-sync.service.ts`, `environments/environments.service.ts`, `eventText.tsx`; testes em `use-environment.int-spec.ts`.

**Muda:**
- `TicketLookup` encontrado passa a ser `{ found: TrackerTicket; assignee: string | null }`. A limpeza do nome (`platformText`, limite 80) vira uma função exportada de `tickets.service.ts`, usada também pela consulta periódica.
- `use()`: se há reserva aberta e o Dev está vazio, **antes da transação** descobre a chave (a gravada, senão `ticketFromBranches`) e faz `lookup`. Dentro dela, o "exige Dev" vale só sem reserva; o responsável entra (`devName`, `devDetected`, `devOrigin: 'tracker'`) se a chave ainda é a mesma e o Dev segue vazio. Grava `used` com `ticketKey` quando preenchido e, com Dev novo, `edited` (origem `tracker`, 1 ms depois).

- [x] Testes (falhando): reservado sem Dev, com responsável → 200, Dev com origem `tracker`, os dois eventos; sem responsável, plataforma falhando, sem conexão e branch sem ticket → 200 sem Dev; Dev já preenchido → a plataforma não é chamada; ticket das branches → `used.ticketKey`; **livre sem Dev continua 400**. O teste atual de recusa no reservado sem Dev passa a esperar 200.
- [x] `eventText.test.tsx`: `used` com ticket → "Marcado em uso por Ana · reserva encerrada · ACME-2".
- [x] Implementar; rodar `use-environment`, `ticket-sync`, `ticket-link`, `tickets` (PASS).
- [x] Commit: `feat(api): usar ambiente reservado sem Dev busca o responsável`

### Tarefa 5 — Card e modal

**Arquivos:**
- Criar `features/environment/Note.tsx` (o `Note` que hoje está dentro do `EnvModal`) e `ReservedDeployNote.tsx` (props `environment`, `onChanged`).
- Alterar `EnvModal.tsx`, `board/EnvCard.tsx`, `actions/UseButton.tsx` (prop `children`, padrão "Usar"), `actions/useEnvironmentAction.ts` (`useDismissDeployNotice`, rota `deploy-notice/dismiss`).
- Testes: criar `features/actions/__tests__/reservedDeploy.test.tsx`; casos em `board/__tests__/EnvCard.test.tsx`.

**Comportamento:** card com `reservedDeployAt` mostra o texto com o ícone, sem botão. No modal, o aviso é o primeiro depois das ações, com o título "Deploy em ambiente reservado"; botões só para `canUse`. "Está em uso" é o `UseButton` (`variant="red"`); "Foi engano" é `ghost`, com envio em `aria-disabled`, sem clique duplo, e falha em `role="alert"` ("Não foi possível dispensar o aviso: …"). Quando o aviso some com o foco nele, o foco vai ao "Fechar" (`useRescueFocus`).

- [x] Testes (falhando): card mostra e esconde; modal com botões para quem reservou e para admin, sem botões para outro membro; "Está em uso" chama `…/use`; "Foi engano" envia `{ expectedReservationId, deployAt }`, o aviso some e o foco vai ao "Fechar"; clique duplo → um pedido; erro aparece; 409 atualiza o board.
- [x] Implementar; rodar os testes do web da área (PASS).
- [x] Commit: `feat(web): aviso de deploy em ambiente reservado no card e no modal`

### Tarefa 6 — Design, spec, e2e e backlog

- [x] Tela `docs/design/screens/App-Ambiente-Reservado-Deploy.html` (aviso, enviando, erro, foco; desktop e 375px) e o card em `App-Board-Variacoes.html`; `SCREENS.md` e `COMPONENTS.md`.
- [x] `e2e/reservations.spec.ts`: reservar → aviso de deploy (como em `deploy-apply.spec.ts`) → card e modal avisam → "Foi engano" → novo deploy → "Está em uso" → "em uso", com o Histórico certo.
- [x] Spec fase 1 §7 ("Expiração" pode deixar em uso; "Usar" no reservado não exige Dev; eventos) e fase 2 §8 (reservado: sem ticket pela branch, com aviso). Nota na história 19 (exceção do reservado) e na [26](26-liga-desliga-das-automacoes.md): a 25 também preenche o ticket na passagem para "em uso"; ver se o interruptor "ticket pela branch" vale ali.
- [x] Atualizar os índices do backlog.
- [x] `pnpm gates --all` (há migração); conferir no navegador (desktop e 375px, só teclado), com capturas em `test-results/homologacao/`.
- [x] Commit: `docs(fase 2): aviso de deploy em reservado na spec, no design e no backlog`
