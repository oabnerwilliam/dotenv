# 02 — Guia do admin e tour do membro

**Estado:** a implementar (plano aprovado em 2026-12-23) · **Branch:** `feat/onb-02-guia-e-tour` · **Depende de:** [01](01-textos-e-dicas.md) · **Spec:** [onboarding](../../superpowers/specs/2026-12-23-onboarding-design.md), "02" e "Publicação para quem já usa" · **Tela:** nova (painel e tour) · **Pedido do usuário em 2026-12-23**

Como admin de uma equipe nova, quero um guia que me leve até o board funcionando; como membro, um tour curto que me ensine o board.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, com TDD; o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** painel "Primeiros passos" para admin e tour do board para os demais, com o estado no servidor.

**Arquitetura:** o progresso é uma regra pura em `shared`, calculada pela API a partir dos dados da equipe. O vínculo guarda o que não dá para calcular (dispensado, pulado, "Entendi", tour visto). O front mostra um painel que não bloqueia e usa o reactour para destacar.

**Tecnologias:** zod, NestJS, Prisma, React Query, Zustand, `@reactour/tour` (3.8.0 aceita React 19), Vitest, Jest, Playwright.

### Restrições globais

- "Sempre dá para sair": painel e tour nunca bloqueiam o app; falha em `/onboarding` esconde os dois, sem erro na tela.
- Sem nome de plataforma fora dos adaptadores. Só tokens: os estilos padrão do reactour são substituídos.
- Toda consulta filtrada pela equipe. Alvos ≥ 44px, teclado, 375px, pt-BR.
- Reactour carregado sob demanda (`import()`), dentro do limite do `check-bundle`.

### Foco da revisão

1. Modal aberto com o guia na tela: o painel fica atrás, e Esc fecha o modal, não o guia (tarefa 4).
2. Elemento a destacar que não existe (membro, menu recolhido em 375px, board sem ambiente livre): nunca destacar o vazio (tarefas 5 e 6).
3. Dois admins: "Entendi" e "Não mostrar mais" de um não afetam o outro (tarefa 3).
4. `/onboarding` falha: o app segue normal (tarefa 4).
5. Troca de conta no mesmo navegador: cada uma vê o seu guia (tarefa 4).

### Tarefa 1 — Telas

- [ ] Criar `docs/design/screens/App-Guia.html` (aberto, minimizado, tudo pronto; desktop e 375px), `App-Guia-Destaque.html` e `App-Tour-Board.html`; alterar `App-Menu-Usuario.html` (itens "Primeiros passos" e "Tour do board"). `COMPONENTS.md` e `SCREENS.md`.
- [ ] **Aprovação do usuário** antes do código.
- [ ] Commit: `docs(design): guia de primeiros passos e tour do board`

### Tarefa 2 — Contrato e regra

**Arquivos:** criar `packages/shared/src/onboarding.ts` e exportar no `index.ts`. Testes: `packages/shared/src/__tests__/onboarding.test.ts`.

**Produz:**

```ts
ONBOARDING_STEPS = ['code', 'tracker', 'project', 'project_connections', 'services', 'environments', 'rules', 'deploys'] as const;
type OnboardingStepId = (typeof ONBOARDING_STEPS)[number];
interface OnboardingFacts {
  codeConnected: boolean;      // há conexão de código com estado 'ok'
  trackerConnected: boolean;
  project: { hasCode: boolean; hasTracker: boolean; hasServices: boolean; hasEnvironments: boolean } | null;
  cleared: readonly OnboardingStepId[];  // pulados e "Entendi"
}
onboardingSteps(facts): { id: OnboardingStepId; state: 'done' | 'skipped' | 'pending' }[]  // na ordem acima

onboardingViewSchema = { guide: 'active'|'dismissed'|'done'|'none', projectSlug: string|null, steps: [...], tourPending: boolean }
onboardingUpdateSchema = união por `action`:
  { action: 'skip', step: 'tracker' } | { action: 'acknowledge', step: 'rules'|'deploys' }
  | { action: 'dismiss' } | { action: 'reopen' } | { action: 'finish' } | { action: 'tour_seen' }
```

Regras: `tracker` é `done` se conectado, senão `skipped` se em `cleared`. `project_connections` pede `hasCode` e, só quando `trackerConnected`, também `hasTracker`. `rules` e `deploys` são `done` quando em `cleared`.

- [ ] Testes (falhando): equipe vazia, tudo `pending`; `tracker` pulado e depois conectado vira `done`; conexão de tarefas criada exige o `hasTracker`; sem ela, só `hasCode`; passo feito fora de ordem conta; o schema recusa `skip` de outro passo.
- [ ] Implementar; PASS. Commit: `feat(shared): passos do onboarding`

### Tarefa 3 — Banco e API

**Arquivos:** `apps/api/prisma/schema.prisma` e migração nova; criar `apps/api/src/onboarding/` (controller, service, module) e registrar em `app.module.ts`. Testes: `apps/api/test/onboarding.int-spec.ts`.

**Banco**, em `Membership`: `onboardingGuide OnboardingGuide?` (enum `active`, `dismissed`, `done`), `onboardingCleared String[] @default([])`, `tourSeenAt DateTime? @db.Timestamptz(3)`. A migração termina com `UPDATE "memberships" SET "tour_seen_at" = now();`. Sem tabela nova (RLS já cobre).

**Produz:** `GET /onboarding` e `PATCH /onboarding`, os dois devolvendo `onboardingViewSchema`.

- Admin com `onboardingGuide` nulo: o primeiro `GET` grava `dismissed` se a equipe já tem ambiente ativo, senão `active`. Isso cobre o "Publicação para quem já usa" da spec.
- Membro: `guide: 'none'`, `steps: []`. Só `tour_seen` é aceito dele; o resto é 403.
- `projectSlug`: o projeto ativo mais antigo.
- `tourPending = tourSeenAt == null && guide !== 'active'`.
- `dismiss` e `finish` também gravam `tourSeenAt` (quem passou pelo guia não recebe o tour). `finish` com passo `pending`: `CONFLICT`. `reopen` volta a `active`.

- [ ] Testes (falhando): os itens acima, mais: dois admins com estados independentes; conexão, projeto, serviço e ambiente de outra equipe não contam; projeto arquivado não vira o do guia; depois de `finish`, apagar um ambiente não reabre.
- [ ] Implementar; PASS. Commit: `feat(api): estado do onboarding por pessoa`

### Tarefa 4 — Painel

**Arquivos:** criar `features/onboarding/` (`useOnboarding.ts`, `steps.ts`, `GuidePanel.tsx`, `useGuideUi.ts` no Zustand para o minimizado); `app/layout/AppShell.tsx`; `lib/queryKeys.ts` e `lib/queryClient.ts`; `apps/web/src/test/server.ts` (padrão: `guide: 'none'`, `tourPending: false`). Testes: `features/onboarding/__tests__/GuidePanel.test.tsx`.

**Produz:**

```ts
useOnboarding()        // consulta por conta (chave com o userId)
useUpdateOnboarding()  // PATCH; grava a resposta no cache
STEP_INFO: Record<OnboardingStepId, { title: string; description: string; concept?: ConceptId;
  path(slug: string | null): string; anchor: string }>
```

- Toda mutação que der certo invalida a consulta do onboarding (no `MutationCache`), para o passo marcar na hora.
- `aside` "Primeiros passos", `z-10` (abaixo dos modais e da nav), sem roubar o foco. Em 375px, barra recolhida embaixo, com folga no fim do `main`.
- Passo atual = o primeiro `pending`: descrição, "Me leve lá", "Mostrar onde"; "Pular" no de tarefas; "Entendi" em regras e deploys. Tudo pronto: "Concluir". Sempre: "Não mostrar mais" e "Minimizar".

| Passo | Título | Descrição | `anchor` |
|---|---|---|---|
| `code` | Conectar a plataforma de código | É de onde vêm os deploys e as branches. | `connection-new` |
| `tracker` | Conectar o gerenciador de tarefas | Traz o título e o status dos tickets. Dá para pular. | `connection-new` |
| `project` | Criar o projeto | Um produto ou sistema da equipe, com o seu próprio board. | `project-create` |
| `project_connections` | Escolher as conexões no projeto | Sem isso, nada é lido. | `project-connections` |
| `services` | Cadastrar os serviços | As aplicações publicadas nos ambientes. | `service-new` |
| `environments` | Cadastrar os ambientes | Os endereços de teste que viram cards no board. | `environment-new` |
| `rules` | Conferir as regras | A liberação automática vem desligada. | `rules` |
| `deploys` | Saber como os deploys chegam | Por leitura da plataforma ou por aviso do pipeline. | `deploys` |

- [ ] Testes (falhando): mostra o progresso e o passo atual; "Me leve lá" navega; criar um serviço marca o passo; pular, "Entendi", "Concluir" e "Não mostrar mais" mandam a ação certa e movem o foco para algo que existe; `guide` diferente de `active` não mostra nada; erro na consulta não mostra nada; trocar de conta troca o painel; com um modal aberto, Esc fecha o modal e o painel continua.
- [ ] Implementar; PASS. Commit: `feat(web): painel de primeiros passos`

### Tarefa 5 — Destaque com reactour

**Arquivos:** criar `features/onboarding/Spotlight.tsx` e `anchors.ts`; `data-tour="<anchor>"` nos elementos das telas da tabela. Testes: `__tests__/Spotlight.test.tsx`.

**Produz:** `findAnchor(anchor: string, timeoutMs = 3000): Promise<HTMLElement | null>` (só elemento visível) e `Spotlight({ steps, onClose })`, com `steps: { anchor: string; content: string }[]`.

- [ ] `pnpm --filter @env/web add @reactour/tour`; conferir a API na versão instalada e se os pacotes `@reactour/*` criam elementos `<style>`. Se criarem sem nonce, a CSP barra: **parar e avisar**.
- [ ] Testes (falhando): "Mostrar onde" navega, espera o elemento e destaca; sem o elemento, nada escurece e um `role="status"` diz "Não achei o botão nesta tela."; botão "Fechar" e Esc saem, com o foco de volta a quem abriu.
- [ ] Implementar (carregado com `import()`); PASS. Commit: `feat(web): destacar onde clicar`

### Tarefa 6 — Tour do board

**Arquivos:** criar `features/onboarding/components/BoardTour.tsx`; `features/board/ui/BoardPage.tsx`; `app/layout/UserMenu.tsx`. Testes: `__tests__/BoardTour.test.tsx` e `app/layout/__tests__/UserMenu.test.tsx`.

> **Da chore 18 (2026-12-24):** na primeira abertura, e ao entrar num projeto, os cards ainda estão caindo (`data-falling` na página, `data-fall` nas peças). O tour e o "Mostrar onde" só medem a posição depois que a marca sai, e um painel novo na tela leva `data-fall`.

**Consome:** `Spotlight`, `findAnchor`, `useOnboarding`, `useUpdateOnboarding`.

- Começa sozinho com `tourPending` e o board com ao menos um ambiente, sem modal de ambiente aberto. Sair ou terminar manda `tour_seen`.
- Passos sem elemento visível são omitidos; o do Histórico usa o botão do menu quando o menu está recolhido.
- Menu do usuário: "Tour do board" para todos (desativado, com "Cadastre um ambiente primeiro", sem ambientes) e "Primeiros passos" só para admin (`reopen`).

| Alvo | Texto |
|---|---|
| colunas | Cada coluna é um status. Livre: ninguém usando. Reservado: alguém guardou por um prazo. Em uso: há trabalho publicado. Bloqueado: fora de uso. |
| primeiro card | Cada card é um ambiente, com o ticket, as branches e quem é Dev e QA. Abra para ver os detalhes e agir. |
| "Reservar" (ou o card) | Reservar guarda o ambiente por um prazo. Dentro dele, Usar marca que está em uso, Liberar devolve e Bloquear tira de uso com um motivo. |
| Histórico no menu | Tudo o que acontece com os ambientes fica no Histórico. |

- [ ] Testes (falhando): começa só nas condições acima; Esc manda `tour_seen` e não volta; board sem card livre; os dois itens do menu por papel.
- [ ] Implementar; PASS. Commit: `feat(web): tour do board`

### Tarefa 7 — Ponta a ponta e entrega

- [ ] Criar `e2e/support/test.ts`: um `test` que responde `GET /onboarding` com `guide: 'none'`, para o painel não cobrir botões dos outros specs; eles passam a importá-lo (conferir os que usam `browser.newContext`).
- [ ] `e2e/onboarding.spec.ts` (com o `test` original): equipe nova, do primeiro passo até "Concluir"; "Não mostrar mais" sobrevive a recarregar; convidado vê o tour uma vez; axe e 375px.
- [ ] `pnpm gates e2e/onboarding.spec.ts`; navegador em desktop e 375px, só teclado, capturas em `test-results/homologacao/`; conferir o reactour no build de produção com a CSP.
- [ ] Revisor, backlog e PR.
