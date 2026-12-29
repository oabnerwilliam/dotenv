# Chore 22 — A página "Aviso do pipeline" vira "Deploys", em três cards

**Estado:** concluída ([PR #168](https://github.com/oabnerwilliam/dotenv/pull/168); plano aprovado em 2026-12-28) · **Só front** · **Branch:** `chore/f2-pagina-deploys` · **Depende de:** nada · **Spec:** [fase 2](../../superpowers/specs/2026-12-01-env-fase2-design.md) (tabela de telas), [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md) (subpáginas) e [onboarding](../../superpowers/specs/2026-12-23-onboarding-design.md), que citam o nome antigo · **Tela:** alterada (subpágina e menu) · **Pedido do usuário em 2026-12-26**

Como quem configura os deploys, quero a página separada em blocos e com um nome que diga o que ela mostra, para achar o que preciso sem ler tudo.

**Por quê:** hoje é uma caixa só, confusa como Regras era antes da [fase 2 · 29](../fase-2/29-regras-em-secoes.md), e o nome não cobre a lista, que mostra também os deploys lidos da plataforma de código.

## Decisões

Do usuário, em 2026-12-26:

- Nome no menu e no título: **Deploys**.
- Três cards, nesta ordem: **"Deploys recentes"** (lista, paginação e a nota do board); **"Como o pipeline se identifica"** (com token e sem token, ou seja, repositórios autorizados); **"Como configurar o pipeline"** (trechos).

Propostas apresentadas no chat e confirmadas com a aprovação do plano, em 2026-12-28:

- O endereço `/configuracoes/aviso-do-pipeline` passa a `/configuracoes/deploys`; o antigo redireciona e mantém `?avisos=`.
- O endereço do aviso e o parágrafo "o endereço abaixo" ficam no topo do segundo card.
- A etiqueta "Aviso do pipeline" em cada linha da lista continua: é a origem, contra "Lido da plataforma".
- Carregando e erro numa caixa só até os dados chegarem, como em Regras.
- Nomes internos (pasta `pipeline-notice`, componentes, rotas da API, arquivos `App-Config-Aviso*`) não mudam.

Na revisão do plano antes de implementar, em 2026-12-29:

- A nota do membro diz "os deploys" no lugar de "os avisos" (decisão do usuário).
- Desenho dos três cards aprovado pelo usuário. As telas `App-Config-Aviso*`, que ainda mostravam a página única, passaram a mostrar a subpágina.
- Só rodam os testes dos arquivos afetados: a regra de testes recortados ([chore 25](25-testes-locais-so-o-necessario.md)) entrou depois da aprovação do plano e vale sobre os comandos das tarefas 2 e 3.
- O atalho "Escolher da conexão" ([fase 4 · 04](../fase-4/04-escolher-repositorio-da-conexao.md)) vai junto para o segundo card, sem mudança.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, com TDD; o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** três cards nomeados e a página com o nome e o endereço novos.

**Arquitetura:** `SettingsPanel plain` com três `Panel title`, o mesmo desenho de `RulesPanel`. Cada título passa a ser o `h2` do card; a seção de fora continua nomeada pelo `h1`.

**Tecnologias:** React, React Router, nuqs, Vitest, Playwright.

### Restrições globais

- Só front: sem API, contrato ou banco.
- Nenhum componente nem token novo; alvos ≥ 44px; 375px; teclado completo; pt-BR.
- Plataformas fictícias em `docs/design` (`neutralidade.test.ts`).

### Foco da revisão

1. Link salvo do endereço antigo com `?avisos=3`: abre a mesma página da lista, e o "Voltar" não fica preso no redirecionamento (tarefa 3).
2. A lista falha: os outros dois cards continuam inteiros (tarefa 2).
3. O foco depois de gerar o token, trocar o token e remover um repositório continua indo para o lugar certo (tarefa 2).
4. Membro vê os três cards, sem botões de gerar ou autorizar, com a nota de sempre (tarefa 2).
5. 375px: endereço, token e identificador longos quebram a linha, sem rolagem horizontal (tarefa 4).

### Tarefa 1 — Telas

- [x] Redesenhar `App-Config-Aviso*.html` com os três cards (desktop e 375px) e trocar o item do menu para "Deploys" em todas as telas de `docs/design/screens/` que o mostram.
- [x] Atualizar `docs/design/docs/SCREENS.md` (lista de subpáginas e tabela de rotas; "Aviso do pipeline" e suas subseções).
- [x] **Aprovação do usuário** antes do código (muda o desenho da página inteira).
- [x] Commit: `docs(design): página Deploys em três cards`

### Tarefa 2 — Três cards

**Arquivos:** `features/pipeline-notice/PipelineNoticePanel.tsx`, `NoticeList.tsx`, `Snippets.tsx`. Testes: `__tests__/PipelineNoticePanel.test.tsx`, `RecentDeploys.test.tsx`.

**Produz:**

```ts
NoticeList({ headingId, headingRef }: { headingId: string; headingRef: RefObject<HTMLHeadingElement | null> })
Snippets({ snippets }: { snippets: PipelineSnippet[] })   // o título passa a ser o do card
```

- Com os dados, `SettingsPanel plain`; antes deles, a caixa única com `PanelStates`.
- `NoticeList` perde o `h3` próprio; o resgate de foco do "Tentar de novo" vai para o `h2` do card.
- Segundo card, nesta ordem: parágrafo de abertura, "Endereço", `h3` "Token" (caixa do token novo, estado, botão e nota do membro) e a `RepositoriesSection`, que mantém o `h3` "Repositórios autorizados" (os trechos e a action citam esse nome).
- Sem trechos, o terceiro card não aparece.

- [x] Testes (falhando): os `h2` são, em ordem, "Deploys recentes", "Como o pipeline se identifica" e "Como configurar o pipeline"; carregando e falha não mostram `h2`; membro vê os três sem botões; lista com falha mantém os outros dois; o foco do "Tentar de novo" da lista vai para "Deploys recentes".
- [x] Implementar; `pnpm --filter @env/web test pipeline-notice` em PASS.
- [x] Commit: `feat(web): aviso do pipeline em três cards`

### Tarefa 3 — Nome e endereço novos

**Arquivos:** `features/settings/settingsPages.ts`, `features/settings/SettingsRedirect.tsx`, `app/router.tsx`, `PipelineNoticePanel.tsx`. Testes: `features/settings/__tests__/`, `features/projects/__tests__/ProjectScope.test.tsx`, `app/layout/__tests__/SideNav.test.tsx` e os três de `pipeline-notice` que abrem a página.

- `{ slug: 'deploys', label: 'Deploys' }` em `SETTINGS_PAGES`; `subject` de `PanelStates` vira `'os deploys'`.
- `SettingsRedirect({ page }: { page?: SettingsPageSlug })`: com `page`, leva a ela mantendo a query; sem, à primeira, como hoje. Sempre `replace`.
- Rota `aviso-do-pipeline` antes da `*`, com `<SettingsRedirect page="deploys" />`.

- [x] Testes (falhando): abrir `…/aviso-do-pipeline?avisos=2` termina em `…/deploys?avisos=2`; "Voltar" não passa pelo antigo; menu e `h1` dizem "Deploys".
- [x] Implementar; `pnpm --filter @env/web test` em PASS.
- [x] Commit: `feat(web): a página Aviso do pipeline vira Deploys`

### Tarefa 4 — Ponta a ponta, textos vizinhos e entrega

- [x] Trocar endereço, título e nome da região em `e2e/pipeline-notice.spec.ts`, `deploy-apply.spec.ts`, `reservations.spec.ts` e `ticket-from-deploy.spec.ts`; no primeiro, um caso para o endereço antigo.
- [x] Atualizar o nome da página nos textos das histórias [onboarding 01](../onboarding/01-textos-e-dicas.md) e [02](../onboarding/02-guia-e-tour.md) e anotar a troca nas três specs do cabeçalho.
- [x] `pnpm gates e2e/pipeline-notice.spec.ts e2e/deploy-apply.spec.ts e2e/reservations.spec.ts e2e/ticket-from-deploy.spec.ts`; navegador em desktop e 375px, só teclado, capturas em `test-results/homologacao/`.
- [x] Revisor, backlog e PR.
- [ ] Depois do deploy em produção, no repositório `dotenv-actions`, em PR próprio: "painel Aviso do pipeline" vira "página Deploys" em `notify-deploy/README.md`, `action.yml` e `notify.sh`. Só texto, sem mover a tag. Registrado em [`pendencias.md`](../pendencias.md).
