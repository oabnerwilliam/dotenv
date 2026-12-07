# Chore 02 — Limpeza de pendências antes da fase 1 (história 09)

**Estado:** concluída · **Branch:** `chore/limpeza-pendencias` · **Depende de:** chore 01 · **Tela:** alterada (painel Aviso do pipeline)

Pendências escolhidas pelo usuário em 2026-12-06 (A, B, C, D). A (`AbortSignal` no `safeFetch`) fica em `pendencias.md`.

## Plano de implementação

### Tarefa 1 — A: tempo limite da importação [back, só teste]
- [ ] Em `apps/api/src/import/__tests__/` (ou `apps/api/test/import.int-spec.ts`, onde já houver o caso `rejected`): adaptador cuja `listEnvironments` nunca resolve + `jest.useFakeTimers`; avançar 15 s; esperar o serviço em `failed` e as demais sugestões intactas. Sem mudar `import.service.ts`.
- [ ] Commit `test(api): tempo limite da leitura de ambientes na importação`.

### Tarefa 2 — B: corrida escolher conexão × remover conexão [back, só teste]
- [ ] Em `apps/api/test/project-connections.int-spec.ts`: disparar em paralelo `PUT` de escolha e `DELETE` da mesma conexão; repetir ~10 vezes. Depois de cada rodada: ou o projeto aponta para a conexão e ela existe, ou ela foi removida e o projeto está sem conexão; nunca aponta para conexão inexistente; respostas só 2xx/409/404 (nunca 500).
- [ ] Commit `test(api): corrida entre escolher e remover a conexão do projeto`.

### Tarefa 3 — C: não trocar o token sem querer [shared, back, front]
**Contrato (`packages/shared`):** `generateIngestTokenSchema = { replace: boolean }` (padrão `false`), exportado com o tipo. Sem código de erro novo: usa `STATE_CHANGED` (409), que já existia.
**API:** `PipelineNoticeService.generate(actor, slug, { replace })`: dentro da transação com `lockProject`, se já existe token e `replace` é falso → 409 `STATE_CHANGED`, sem tocar no token. Com `replace: true` mantém o comportamento atual (troca).
**Front:** "Gerar token" envia `replace: false`; "Gerar de novo" (depois do modal de confirmação que já existe) envia `replace: true`. Em `STATE_CHANGED`: invalidar a consulta do painel e mostrar o estado atual com `role="status"`: "Outro admin já gerou o token. Mostrando o estado atual."
- [ ] Teste do schema (`replace` ausente = `false`).
- [ ] int-spec: gerar sem token → 200; gerar de novo sem `replace` → 409 `STATE_CHANGED` e o token anterior continua válido; com `replace: true` → 200 e o anterior deixa de valer; duas gerações simultâneas sem `replace` → exatamente uma 200; não-admin → 403; outra equipe → 404.
- [ ] Teste do painel: "Gerar token" com 409 atualiza e avisa; "Gerar de novo" envia `replace: true`.
- [ ] Atualizar `docs/backlog/fase-2/05-*.md` se citar a rota; revisar o e2e `pipeline-notice.spec.ts` (deve seguir verde).
- [ ] Commit `fix: recusar gerar token do pipeline quando já existe`.

### Tarefa 4 — D: foco depois de escolher no seletor [front]
- [ ] Em `apps/web/src/features/settings/__tests__/ServicesPanel.test.tsx`: abrir "Escolher da conexão", navegar e escolher só com teclado (`user.keyboard`); esperar `document.activeElement` num elemento previsível (o campo preenchido ou o botão "Escolher da conexão"; decidir ao ver o comportamento atual e fixar no teste). Se o foco cair em `body`, corrigir em `ServiceModal.tsx`.
- [ ] Commit `test(web): foco depois de escolher da conexão` (ou `fix(web): ...` se houver correção).

### Tarefa 5 — Fechar
- [ ] Remover as linhas A, B, C, D de `docs/backlog/pendencias.md` (linhas das origens "História 09 da fase 2 (revisão)", "História 03 da fase 2", "História 05 da fase 2" do token, "História 06 da fase 2" do foco).
- [ ] Portões com `pnpm gates` (specs: `e2e/pipeline-notice.spec.ts`, `e2e/connections.spec.ts`), revisor, PR, CI verde, merge com squash.

## Resultado
A, B e C feitos como planejado. D: o foco já voltava ao seletor (sem bug); ficou o teste. Pendência E segue em `pendencias.md`.
