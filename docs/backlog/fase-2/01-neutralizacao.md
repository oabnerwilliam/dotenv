# 01 — Neutralização do modelo e da interface

**Estado:** implementada, em revisão · **Depende de:** nenhuma · **Spec:** fase 2, §2 (anti-objetivo 1), §6 · **Origem:** esboço da §9 da spec da fase 2

Como equipe que usa qualquer repositório de código e qualquer gerenciador de tarefas, quero que o .env não carregue nome de marca no modelo, na API nem nas telas, para depois ligar a plataforma que eu usar sem refazer o núcleo.

## Critérios de aceite
- [x] `Origin` vale `manual | code | tracker | pipeline` no banco, no Prisma, em `packages/shared` e na API. O valor `pipeline` ainda não é gravado por ninguém.
- [x] `githubEnvironment` virou `pipelineEnvironment` e `ticketJiraStatus` / `ticket.jiraStatus` virou `ticketStatus`, do banco à tela, inclusive no histórico já gravado (campo `ticketJiraStatus` dentro dos eventos).
- [x] Rótulos: "Status do ticket" (edição e drawer), "Ambiente no pipeline" (Configurações), com as dicas sem marca. A etiqueta de origem mostra "Manual", "Código", "Tarefas" ou "Pipeline".
- [x] Os dados existentes sobrevivem à migração: `github` vira `code`, `jira` vira `tracker`, colunas são renomeadas sem perder valor.
- [x] Os HTMLs e os `.md` de `docs/design/` não citam marca (plataformas só como exemplo onde a spec manda, nunca no produto), sem mudar layout nem tokens.
- [x] Um teste automatizado falha se aparecer nome de marca (`github`, `gitlab`, `bitbucket`, `azure`, `jira`, `taiga`) fora da lista de exceções.
- [x] Os cinco portões ficam verdes.

## Fora de escopo
- Registro de provedores, conexões, adaptadores, aviso do pipeline: histórias seguintes.
- `Service.repository` como referência estruturada e regex do ticket por plataforma: dependem de conexão (história 02). Nesta história o texto livre e `[A-Z]+-\d+` ficam como estão.
- Ajuste da consistência de branches (base neutra): história própria, depois desta.
- Nenhum comportamento novo; nenhuma tela nova ou alterada além de textos.

## Decisões do usuário (2026-12-01)
1. **Migração nova**, sem reescrever as antigas.
2. **Etiqueta de origem** com nomes genéricos por tipo; o nome da plataforma chega com o registro de provedores, na história de Conexões.
3. **Varredura** cobre código e `docs/design/`.

## Plano de implementação

Código conferido contra a `main` (`a29db15`) por leitura; nada foi executado.

### O que existe hoje (marcas)
| Onde | O quê |
|---|---|
| `schema.prisma` e migração `configuracoes` | enum `origin('manual','github','jira')`, `github_environment`, `ticket_jira_status` |
| `packages/shared` | `originSchema`, `jiraStatus` (`board.ts`, `environment-edit.ts`), `githubEnvironment` (`board.ts`, `settings.ts`), campo `ticketJiraStatus` do evento (`events.ts`) |
| API | `environment-view.ts`, `environments.service.ts` |
| Web | `EditForm`, `editValues`, `LinkedSection`, `OriginTag`, `EnvironmentModal`, `EnvironmentsPanel`, `Vitrine`, `src/test/*` |
| e2e | `support/seed.ts` (SQL com `ticket_jira_status`) e specs |
| Design | `COMPONENTS.md`, `DESIGN.md`, `SCREENS.md`, `index.html` e 65 HTMLs em `screens/` |

### Tarefas (uma por vez, TDD, commits pequenos)
1. **Teste de varredura primeiro (vermelho).** `packages/shared/src/__tests__/neutralidade.test.ts` lê os arquivos de `apps/*/src`, `packages/*/src`, `e2e`, `schema.prisma` e `docs/design`, e falha em marca. Exceções: `generated/`, `dist/`, migrações antigas, o futuro `adapters/`. Fica vermelho e vai ficando verde a cada tarefa.
2. **Contrato em `packages/shared`**: `originSchema`, `ticketStatus`, `pipelineEnvironment`, campo do evento; testes ajustados.
3. **Banco**: `schema.prisma` + migração nova que renomeia colunas, o enum (`github`→`code`, `jira`→`tracker`, `+pipeline`) e reescreve `ticketJiraStatus` → `ticketStatus` dentro do JSON dos eventos. Regenerar o cliente Prisma. Testar a migração com dados antigos no banco de teste.
4. **API**: `environment-view`, `environments.service` e testes de integração.
5. **Web**: formulários, drawer, painel de Configurações, `OriginTag`, `Vitrine`, mocks de teste. Rótulos novos, nenhum `toLowerCase`.
6. **e2e e seed**: colunas novas no SQL do seed; specs com os rótulos novos.
7. **Design**: trocar os textos nos `.md` e nos HTMLs por script, revisando o diff; sem mexer em layout, classes ou tokens. `DESIGN.md` hoje cita rotas de onboarding com marca (`/onboarding/github`, `/onboarding/jira`); reescrever sem marca, como exemplo.
8. **Portões**, um por vez; conferir no navegador (desktop e 375px) o drawer, a edição e Configurações > Ambientes; revisor.

### Riscos
- A migração mexe em enum do Postgres (`ALTER TYPE ... RENAME VALUE` e `ADD VALUE`); testar com banco já populado.
- O histórico guarda o nome do campo dentro do JSON; se faltar a conversão, eventos antigos quebram a leitura do histórico (história 11 ainda não existe, mas o drawer lê `changes`).
- Substituição em massa nos HTMLs: conferir o diff para não alterar texto que não é marca.

### Registro para depois
- A etiqueta passará a mostrar a plataforma na história de Conexões (registro de provedores).
- Regex do ticket por plataforma e `Service.repository` estruturado: história 02.

## Decisões técnicas tomadas na implementação (2026-12-01)
- O objeto aninhado do ticket usa `ticket.status` (e não `ticket.ticketStatus`, que repetiria a palavra). A coluna do ambiente e o campo do histórico continuam `ticketStatus`/`ticket_status`, como diz a spec.
- A varredura ignora também a pasta `adapters/` (ainda inexistente) e `generated/`, `dist/` e `test-results/`. Não olha `docs/superpowers` (specs e planos citam as plataformas de propósito) nem as migrações antigas.
- Os HTMLs `App-Onb-GitHub` e `App-Onb-Jira` viraram `App-Onb-Codigo` e `App-Onb-Tarefas` (arquivos, links e `index.html`); as telas seguem como referência para a história de Conexões.
- Nas telas, os indicadores de sync e as etiquetas de origem usam "Código", "Tarefas" e "Pipeline" até existir o registro de provedores.
- Nos testes de autenticação, o provedor de login "de outro tipo" passou a se chamar `outro-provedor`; não era a marca do produto, só dado de teste.
