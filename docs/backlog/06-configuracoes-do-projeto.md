# 06 — Configurações do projeto

**Estado:** a fazer · **Depende de:** 05 · **Spec:** §6, §7, §8 · **Tela:** `App-Config`

Como membro, quero cadastrar serviços, ambientes e regras do projeto.

## Situação em 2026-11-29 (pausada pelo usuário, antes dos portões finais)
Implementada, commitada na branch `feat/06-configuracoes-do-projeto` e sem push. Homologador: APROVADO em `696de22`. Revisor: APROVADO em `696de22` (cinco portões verdes); a conferência das correções em `415b809` leu o diff sem achado grave, rodou `lint` e `typecheck` (verdes) e ficou sem parecer, porque o `pnpm test` foi encerrado por falta de memória. Depois disso só mudou documentação.

**Falta:**
1. `pnpm test`, `pnpm test:e2e` e `pnpm build` sobre o HEAD, e o parecer final do revisor.
2. Marcar os critérios (o de arquivar com a ressalva D1), os passos e o estado.
3. Push, PR com o comentário de pareceres e destinos, screenshots (só com dados fictícios; os do homologador mostram nomes do banco de desenvolvimento e não podem ir) e merge com squash.

**Destinos já decididos**
- Corrigido no PR: limite bruto do nome antes do NFC; teste intermitente `accessAndSignOut`; "Remover" quebrando linha em 375px; teste da trava em toda escrita; `COMPONENTS.md` com o tamanho `row`.
- Registrado: edição em duas abas, foco no `body` com projeto arquivado por fora, faixa de falha fora da vista e limite de ambientes (`pendencias.md`); `extractTicket` com ocorrências vazias (07); projeto cruzado em `environment_services` (08); `assertCanArchive` (09 e 10).
- Descartado: falha ao ordenar não recarrega (raro, corrige ao focar a aba); dois botões "Editar :nome" (segue o design); Enter no jsdom (coberto no e2e); "Regras salvas." com botões ativos (mensagem verdadeira); 500 em `PUT rules` com espera acima de 2,5 s (anormal, nada é gravado); clique duplo com mouse perde o foco (cosmético); última ordem entre abas vale (contrato do plano); botão ativo após o 51º recusado (raro).
- Anotar no PR: pacote do web de 898 kB para 1.082 kB (divisão por rota na 12); ajustes técnicos relatados (`lock-timeout.ts`, `projectNotFound`, índice em `service_id`, tamanho `row`).

## Critérios de aceite
- [ ] Serviços: criar, editar, ordenar e remover (nome, repositório opcional, branch base).
- [ ] Remover serviço pede confirmação e apaga as branches registradas dele.
- [ ] Ambientes: criar, editar e arquivar (nome, tipo, GitHub environment opcional).
- [ ] Nome de ambiente único no projeto sem diferenciar maiúsculas, guardado como digitado.
- [ ] Arquivar ambiente com reserva ou bloqueio aberto é recusado com explicação.
- [ ] Regras: regex do ticket, prazo padrão e validação de consistência.
- [ ] Regex inválida, não suportada ou com mais de 100 caracteres é recusada ao salvar; a execução usa um motor de tempo linear (RE2), que não trava.
- [ ] Salvar e Descartar como no design; erros aparecem no campo.
- [ ] Criar e arquivar ambiente geram evento no histórico (tabela Event).
- [ ] Isolamento entre equipes testado.

## Notas técnicas
- Cria Service, Environment, EnvironmentService e Event.
- O registro de eventos é um serviço único da API, usado pelas histórias 08–10.

## Fora de escopo
Regras do Jira, liberação automática, importação do GitHub.

## Plano de implementação

Conferido contra a `main` em `c25c9a0` (Prisma 7.10.1, Zod 4, react-hook-form 7.92, radix-ui 1.8, `re2js` 2.10.0 no npm, ainda não instalado). Nenhuma linha de `pendencias.md` toca nos arquivos desta história.

### Ordem e paralelismo
1. **designer**: Tarefa 0.
2. **dev-back**: Tarefas 1 e 2 (contrato em `packages/shared`).
3. Em paralelo: **dev-back** faz 3 a 6; **dev-front** faz 7 a 11. A 7 não depende do contrato nem do desenho. A 8, a 9 e a 10 precisam dos dois.
4. A 11 (e2e) precisa da API e da tela. Os cinco portões rodam no fim.

### Decisões
D1, D2, D3 e D5 foram decididas pelo usuário em 2026-11-28; D4 e D6, pelo orquestrador (sessão autônoma). Todas seguem a recomendação.

| # | Pergunta | Decisão |
|---|---|---|
| D1 | O critério "arquivar com reserva ou bloqueio aberto é recusado" não pode ser cumprido por inteiro aqui: reserva nasce na 09 e bloqueio na 10. | Fazer aqui o ponto de extensão, a recusa na tela e o teste com uma recusa simulada; a regra real e o teste com dados ficam nas 09 e 10, que já os preveem. Marcar o critério com essa ressalva. |
| D2 | Rótulo do prazo de um dia: "24 horas" (spec §7, história 09) ou "1 dia" (spec §6, design)? | "24 horas". |
| D3 | Nome de serviço repetido muda só nas maiúsculas (`ui` e `UI`)? | Recusar, como nos ambientes. |
| D4 | Onde ficam "Arquivar", "Remover" e a ordenação, que o design não desenha? | Botões na própria linha; o designer desenha e o PR leva screenshots para o usuário conferir. |
| D5 | Editar nome, tipo ou GitHub environment gera evento no histórico? A spec §7 cita "edição". | Não: os critérios pedem só criar e arquivar; "edição" é a manual da história 08. |
| D6 | Os modais novos herdam a pendência do PR #10 (fechar durante o envio e o pedido falhar não avisa nada). | Manter em `pendencias.md` e resolver depois para todos os modais de uma vez. |

### Contratos (`packages/shared/src/`)
Arquivos: `ticket.ts`, `duration.ts`, `settings.ts`, `events.ts`, exportados em `index.ts`.

```ts
// ticket.ts (re2js)
validateTicketRegex(pattern: string): string | null             // mensagem de erro ou null
extractTicket(texto: string, pattern: string): string | null    // 1ª ocorrência não vazia, em maiúsculas

// duration.ts
durationSchema = 'H4'|'D1'|'D3'|'UNTIL_RELEASED'                // os valores do enum DefaultDuration do Prisma
DURATION_LABEL = { H4: '4 horas', D1: '24 horas', D3: '3 dias', UNTIL_RELEASED: 'Até liberar' }

// settings.ts
serviceSchema      = { id, name, repository: string|null, baseBranch, order: int }
serviceListSchema  = serviceSchema[]
serviceInputSchema = { name: 1..40, repository: ≤140|null, baseBranch: 1..120 }
serviceOrderSchema = { ids: guid[] ≤50, sem repetição }
envTypeSchema      = 'internal'|'external'|'base'
ENV_TYPE_LABEL     = Interno, Externo, Base
environmentSchema      = { id, slug, name, type, githubEnvironment: string|null }
environmentListSchema  = environmentSchema[]
environmentInputSchema = { name: 1..40, type, githubEnvironment: ≤80|null }
rulesSchema        = { ticketRegex, defaultDuration, validateConsistency: boolean }   // corpo e resposta
SERVICE_LIMIT = 50

// events.ts
originSchema    = 'manual'|'github'|'jira'
eventTypeSchema = 'environment_created'|'environment_archived'|'edited'|'reserved'|'released'|'expired'|'blocked'|'unblocked'
eventDataSchema = discriminatedUnion('type', [ {type:'environment_created'}, {type:'environment_archived'} ])
```

**Textos de entrada:** aparados; nos opcionais, vazio vira `null`. Todos passam pela mesma recusa de caracteres invisíveis e de controle do `nameSchema` de `team.ts` (um `\u0000` viraria erro 500 no Postgres); exportar de lá o que for preciso, sem copiar a expressão. Nomes de ambiente e de serviço são normalizados em NFC, para o mesmo acento não virar dois nomes. A caixa nunca muda.

**Rotas** (sob `/projects/:project`; admin e membro):

| Rota | Corpo | Sucesso | Erros próprios |
|---|---|---|---|
| `GET services` | — | 200 `Service[]` por `order` | — |
| `POST services` | `serviceInputSchema` | 201 `Service`, no fim da ordem | 409 `CONFLICT` `fields.name`; 51º → 400 `VALIDATION` sem `fields` |
| `PUT services/order` | `serviceOrderSchema` | 200 `Service[]` | `ids` diferentes do conjunto atual → 409 `STATE_CHANGED` |
| `PATCH services/:id` | `serviceInputSchema` | 200 `Service` | 404; 409 `fields.name` |
| `DELETE services/:id` | — | 200 `Service` removido | 404 |
| `GET environments` | — | 200 `Environment[]` ativos, por nome (pt-BR) | — |
| `POST environments` | `environmentInputSchema` | 201 `Environment` | 409 `fields.name` |
| `PATCH environments/:env` | `environmentInputSchema` | 200 `Environment` | 404; 409 `fields.name` |
| `POST environments/:env/archive` | — | 200 `Environment` | 404; 409 `CONFLICT` da recusa de arquivar |
| `GET rules` | — | 200 rules | — |
| `PUT rules` | `rulesSchema` | 200 rules | 400 `fields.ticketRegex` |

Projeto inexistente, arquivado ou de outra equipe → 404 "Projeto não encontrado." (`findOwned`). Serviço ou ambiente de outro projeto → 404 "Serviço não encontrado." / "Ambiente não encontrado.". Trava ocupada → 409 `CONFLICT` (o mesmo texto do `lockTeam`). Nenhum `ErrorCode` novo.

**Mensagens:** "Já existe um serviço com este nome." · "Já existe um ambiente com este nome." · "Um projeto pode ter no máximo 50 serviços." · "A lista de serviços mudou. Confira e tente de novo." · "Informe o padrão do ticket." · "O padrão pode ter no máximo 100 caracteres." · "Este padrão é inválido ou não é suportado." · "Este padrão é complexo demais. Simplifique." Campos: "Informe o nome do serviço.", "Informe o nome do ambiente.", "Informe a branch base.", "Escolha o tipo.", "Escolha o prazo.".

### Tarefa 0 — Telas [designer]
Há trabalho de design: `App-Config` só mostra a tabela de ambientes com "Editar", a de serviços sem nenhuma ação e as regras sem estados.

**Entregar em `docs/design/screens/` (nomes `App-Config*`), desktop e 375px, com dados fictícios:**
- [ ] Página na ordem Projeto (já existe, `App-Projeto-Config`), Ambientes, Serviços, Regras. Sem status do Jira, liberação automática, busca, Conexões ou troca de equipe.
- [ ] Ambientes: tabela Nome, Tipo (o design diz "Tag"), GitHub environment ("—" quando vazio) e ações Editar e Arquivar; "+ Novo ambiente"; vazio.
- [ ] Modal novo/editar ambiente: normal, erro de campo, nome repetido, enviando, falha geral.
- [ ] Modal arquivar: confirmação (o que acontece; não há desarquivar), enviando, recusado com a explicação da API, outra pessoa já arquivou.
- [ ] Serviços: ordem, nome, repositório ("—"), branch base, subir, descer, Editar, Remover; "+ Novo serviço"; vazio; limite de 50; ordenando; falha ao ordenar.
- [ ] Modal novo/editar serviço (branch base começa em `main`): os mesmos estados do de ambiente.
- [ ] Modal remover serviço: avisa que as branches registradas dele são apagadas em todos os ambientes e que não dá para desfazer; enviando, falha, já removido.
- [ ] Regras: validar consistência, padrão do ticket (mono, com a dica atual), prazo padrão; "Salvar alterações" e "Descartar" dentro do painel; sem mudança (desativados), alterado, salvando, salvo, erro no campo, falha geral.
- [ ] Carregando, falha sem dados e falha ao atualizar, por painel.
- [ ] `SCREENS.md` (textos, nomes acessíveis, destino do foco, linha de Configurações sem "chegam em breve"), `COMPONENTS.md` e `docs/design/index.html`.
- [ ] Commit `docs(design): telas de configurações do projeto`.

### Tarefa 1 — Regex de ticket [back]
**Arquivos:** `packages/shared/src/ticket.ts` (validar e extrair); `__tests__/ticket.test.ts`; `package.json` com `re2js@^2` (respeitar o `minimumReleaseAge`).

API: `RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE)`, `matcher(texto)`, `find()`, `group()`, `programSize()`; `compile` lança exceção em padrão inválido ou não suportado.

- [ ] `extrai a primeira ocorrência em maiúsculas`: `extractTicket('feat/ac-12-x','[A-Z]+-\\d+') === 'AC-12'`.
- [ ] `sem ocorrência, padrão inválido ou ocorrência vazia devolvem null`, sem lançar.
- [ ] `recusa vazio, longo demais e não suportado`: vazio, 101 caracteres, `(`, `(a)\\1`, cada um com a sua mensagem; o padrão de fábrica passa.
- [ ] `recusa programa grande demais`: um padrão de até 100 caracteres cheio de repetições (ex.: `a{1000}b{1000}`) → "complexo demais". Limite inicial: `programSize() > 1000`. Tempo linear não é tempo pequeno: o custo cresce com o tamanho do programa, e a 07 roda o padrão em todas as branches do board.
- [ ] `(a+)+$ contra 10 000 caracteres termina em menos de 1 s`.
- [ ] Commit `feat(shared): extração segura de ticket`.

### Tarefa 2 — Contratos de configurações e eventos [back]
**Arquivos:** `packages/shared/src/{duration,settings,events,team,index}.ts`; `__tests__/{duration,settings,events}.test.ts`.

- [ ] `apara os textos e troca opcional vazio por null`.
- [ ] `recusa nomes invisíveis, longos e com controle` (`it.each` nos textos de entrada).
- [ ] `nome decomposto sai em NFC e a caixa é mantida`.
- [ ] `ordem recusa id repetido, id que não é uuid e mais de 50`.
- [ ] `rulesSchema leva a mensagem do validateTicketRegex ao campo ticketRegex`.
- [ ] `todo prazo e todo tipo têm rótulo`; `eventDataSchema recusa tipo desconhecido`.
- [ ] Commit `feat(shared): contratos de configurações e eventos`.

### Tarefa 3 — Banco e eventos [back]
**Arquivos:**
- `apps/api/prisma/schema.prisma` e migração nova: modelos e enums abaixo.
- `apps/api/src/events/{events.module,events.service}.ts`: registro único de eventos.
- `apps/api/src/app.module.ts`.
- `apps/api/test/{events,db,rls}.int-spec.ts` (`BUSINESS_TABLES` ganha as quatro tabelas).

**Modelos** (ids `uuid`, nomes em `snake_case` com `@map`, datas `Timestamptz(3)`):
- `Service(id, projectId, name, repository?, baseBranch, order)`; único `(project_id, lower(name))`.
- `Environment(id, projectId, name, slug, type, githubEnvironment?, usage 'free'|'in_use' default 'free', usageSince default now, usageOrigin, ticketKey?, ticketTitle?, ticketJiraStatus?, ticketOrigin, devName?, devOrigin, qaName?, qaOrigin, version default 0, archivedAt?, createdAt)`; únicos parciais `(project_id, lower(name))` e `(project_id, slug)` `WHERE archived_at IS NULL`.
- `EnvironmentService(environmentId, serviceId, branch?, deployedAt?, branchOrigin)`, chave `(environmentId, serviceId)`, apagado em cascata com o serviço.
- `Event(id, projectId, environmentId, actorId?, type, data Json, origin, occurredAt, dedupeKey? unique)`; índice `(projectId, occurredAt, id)`; `actorId` aponta para `users`.
- Todas as origens com padrão `manual`.

**Migração:** gerar com `pnpm --filter @env/api exec prisma migrate dev --create-only --name configuracoes`, revisar o SQL e só então aplicar.
- Os índices com `lower(name)` e os parciais são escritos à mão (o Prisma 7 não os declara sem recurso em preview). Por isso o `Service` não leva `@@unique` no schema.
- Conferir que o SQL gerado não traz `DROP INDEX` de `teams_singleton_key` nem de `invites_team_id_email_pending_key`; se trouxer, retirar.
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` nas quatro tabelas.
- Se o Prisma pedir para recriar o banco, parar: apaga os dados de desenvolvimento.

**Produz:** `EventsService.record(tx, { projectId, environmentId, actorId, data, occurredAt, dedupeKey? }): Promise<void>`. `data.type` vai para a coluna `type`; o resto, para `data`.

- [ ] `events.int-spec` `record grava tipo, autor, origem manual e horário`.
- [ ] `events.int-spec` `a mesma dedupeKey não duplica nem aborta a transação` (`createMany` com `skipDuplicates`; uma gravação depois dela, na mesma transação, vale).
- [ ] `db.int-spec` `os índices escritos à mão existem` (os novos e os dois antigos, por `pg_indexes`).
- [ ] RLS coberto pelo `rls.int-spec` existente.
- [ ] Commit `feat(api): modelos de ambientes, serviços e eventos`.

### Tarefa 4 — API de serviços [back]
**Arquivos:**
- `apps/api/src/common/lock-team.ts` → extrair o tratamento do prazo para ser usado também por `lockProject(tx, teamId, projectId)` (`common/lock-project.ts`): trava a linha do projeto ativo da equipe (`FOR NO KEY UPDATE`); sem linha → `NOT_FOUND`.
- `apps/api/src/project-services/{project-services.module,project-services.controller,project-services.service}.ts` (o nome evita `services/ServicesService`).
- `apps/api/test/project-services.int-spec.ts`; `common/__tests__/lock-project.spec.ts`.

**Regras:** o serviço recebe `teamId` e o slug, resolve com `ProjectsService.findOwned` e filtra tudo pelo `projectId` obtido. Toda escrita é uma transação que começa com `lockProject`: nome repetido, limite de 50 e ordem são conferidos sem corrida. O nome é comparado com `lower(name) = lower($1)` por `$queryRaw` parametrizado (o `mode: 'insensitive'` do Prisma usa `ILIKE`, em que `%` e `_` são curingas). `:id` que não é uuid → 404 antes do banco. `PUT order` declarado como rota própria.

- [ ] `cria no fim da ordem e lista por ela`.
- [ ] `nome repetido sem diferenciar maiúsculas responde 409 no campo name` (criar e editar; mudar só a caixa do próprio nome funciona; `_` e `%` não são curingas).
- [ ] `o 51º serviço responde 400`, inclusive com duas criações simultâneas no 50º lugar.
- [ ] `ordenar grava a nova ordem`; `lista de ids desatualizada ou alheia responde 409 sem gravar`.
- [ ] `remover apaga as branches registradas do serviço` (inserir `EnvironmentService` direto no banco) e mantém os ambientes.
- [ ] `isolamento`: outra equipe e outro projeto → 404 em todas as rotas, nada muda no banco.
- [ ] Commit `feat(api): serviços do projeto`.

### Tarefa 5 — API de ambientes [back]
**Arquivos:** `apps/api/src/environments/{environments.module,environments.controller,environments.service,slug}.ts`; `environments/__tests__/slug.spec.ts`; `apps/api/test/environments.int-spec.ts`.

**Regras:**
- Mesmo esquema de travas e filtros da Tarefa 4. `:env` que não passa no `slugSchema` → 404.
- Slug: `slugify(name)`; com menos de 2 caracteres, `ambiente` (ou `ambiente-x`, com o que sobrou). Colidindo com um ativo, `-2`, `-3`…, cortando a base para caber em 40. Renomear não muda o slug. Arquivado libera nome e slug.
- Criar e arquivar gravam o evento na mesma transação, com o `userId` de quem agiu e o horário do `Clock`. Editar o cadastro não gera evento (D5) nem incrementa `version`, que é do formulário da 08.
- Não criar linhas de `EnvironmentService` ao criar o ambiente: elas nascem na 08.
- Arquivar chama `assertCanArchive(tx, environmentId)` dentro da transação, vazio aqui. As histórias 09 e 10 o implementam com teste e precisam usar a mesma trava ao reservar e bloquear.

- [ ] `slug.spec`: nome com acento e espaço; nome curto ou sem letras latinas; colisão em 40 caracteres.
- [ ] `guarda o nome como digitado e lista por nome`.
- [ ] `nome repetido sem diferenciar maiúsculas responde 409 no campo name`; `nome arquivado pode ser reutilizado, com o mesmo slug`.
- [ ] `slug ganha -2 se colidir`; `renomear não muda o slug`; `duas criações simultâneas não repetem nome nem slug`.
- [ ] `criar e arquivar geram um evento cada`; `falha ao gravar o evento desfaz a ação`.
- [ ] `recusa de assertCanArchive responde 409 e não arquiva nem grava evento` (método substituído no teste).
- [ ] `ambiente arquivado ou inexistente responde 404`; `isolamento` → 404 em todas as rotas.
- [ ] Commit `feat(api): ambientes do projeto`.

### Tarefa 6 — API de regras [back]
**Arquivos:** `apps/api/src/rules/{rules.module,rules.controller,rules.service}.ts`; `apps/api/test/rules.int-spec.ts`. Sem migração: as colunas já existem em `projects`.

**Regras:** `PUT` substitui os três campos, com `updateMany` filtrado por `id`, `teamId` e `archivedAt: null`; sem linha → 404. Entre duas gravações, vale a última.

- [ ] `devolve os padrões de um projeto novo`.
- [ ] `grava e devolve as regras`.
- [ ] `regex inválida, não suportada, longa ou complexa responde 400 no campo ticketRegex e não grava`.
- [ ] `isolamento` → 404.
- [ ] Commit `feat(api): regras do projeto`.

### Tarefa 7 — Componentes que a tela reutiliza [front]
Caminhos do web relativos a `apps/web/src/`.

**Arquivos:**
- `features/members/{Panel,ConfirmModal,useModalClose}` → `components/ui/` (agora usados por duas áreas); `isGone` → `lib/mutations.ts`. Ajustar os imports; sem mudar comportamento.
- `components/ui/Field.tsx`: soma o `aria-describedby` recebido à dica e ao erro; mantém o `aria-invalid` recebido quando não há `error`.
- `components/ui/Select.tsx`: opção longa quebra linha e o check não encolhe.
- `pages/dev/Vitrine.tsx` e `e2e/vitrine.spec.ts`.

- [x] Refatoração: os testes de membros continuam verdes sem mudar asserções. Commit `refactor(web): painel e confirmação como componentes`.
- [x] `Field.test` `mantém aria-describedby e aria-invalid recebidos`.
- [x] `vitrine.spec` `em 375px, opção longa do Select quebra e o check aparece`.
- [ ] Commit `fix(web): atributos do Field e opção longa no Select`.

As outras duas pendências da 02 sobre o `Select` (lista longa sem indicação e lista vazia sem mensagem) foram para a história 11: aqui as listas têm 3 e 4 opções fixas. `hint`, `className` e `error` nos demais controles só se o desenho pedir.

### Tarefa 8 — Página e regras [front]
**Arquivos:**
- `features/settings/SettingsPage.tsx`: `ProjectPanel` e os três painéis; sai a nota "chegam em breve".
- `features/settings/{RulesPanel,SettingsStates,useRules}.ts(x)`: consulta, gravação e estados.
- `lib/queryKeys.ts`: `services`, `environments` e `rules`, com `(userId, slug)`.
- `test/settings.ts` (API de mentira) e `test/server.ts`: respostas padrão vazias para as três consultas. Sem isso, os testes que abrem `/p/:projeto/configuracoes` (projetos, menu) quebram com `onUnhandledRequest: 'error'`.

**Regras:** React Query para os dados, com `networkMode: 'always'` nas gravações e trava por `useRef` contra envio duplo. 404 do projeto atualiza a lista de projetos (a tela passa a "não encontrado"). O formulário nasce dos dados carregados; busca nova só o atualiza se ele não foi alterado, e nunca sobrescreve o digitado. Salvar e Descartar dependem de `isDirty`, desativados por `aria-disabled` (o botão focado não perde o foco) e ignorando acionamentos; sucesso e descarte usam `reset`. `Controller` no `Select` e no `Switch`; erros por `applyApiErrors` e `displayError`.

- [x] `mostra as regras do projeto e os três painéis`.
- [x] `sem mudança, Salvar e Descartar ficam desativados`.
- [x] `Descartar volta ao salvo`; `Salvar envia as três regras e volta a desativar, com o foco no botão`.
- [x] `regex recusada mostra o erro no campo e foca nele, sem enviar quando o schema já recusa`.
- [x] `falha geral mostra a faixa e mantém o digitado`; `dois envios no mesmo instante mandam um pedido só`.
- [x] `nova busca não sobrescreve o que está sendo editado`.
- [x] `carregando, falha sem dados e falha ao atualizar` com "Tentar de novo".
- [ ] Commit `feat(web): regras do projeto`.

### Tarefa 9 — Ambientes [front]
**Arquivos:** `features/settings/{EnvironmentsPanel,EnvironmentModal,ArchiveEnvironmentModal,useEnvironments}.ts(x)`.

**Regras:** nome na tabela com `<EnvName size="inline">`; GitHub environment em mono; tipo em `Tag`. Nomes acessíveis "Editar :nome" e "Arquivar :nome" (os botões "Renomear" e "Arquivar" do painel Projeto precisam continuar únicos). Modais com React Hook Form e `zodResolver(environmentInputSchema)`, montados só enquanto abertos; padrões de `ProjectCreateModal` (modais de formulário) e `ConfirmModal` (arquivar). 404 atualiza a lista.

- [x] `lista os ambientes com tipo e GitHub environment`; `vazio`.
- [x] `criar envia o nome como digitado, fecha e mostra a linha`.
- [x] `editar abre preenchido e atualiza a linha`.
- [x] `nome repetido aparece no campo, com o modal aberto`; `dois envios mandam um pedido só`.
- [x] `arquivar pede confirmação e tira a linha, com o foco no título do painel`.
- [x] `recusa ao arquivar mostra a explicação no modal e mantém a linha`.
- [x] `já arquivado por outra pessoa: aviso, lista atualizada e botão desativado`.
- [x] `carregando e falhas` do painel.
- [ ] Commit `feat(web): ambientes nas configurações`.

### Tarefa 10 — Serviços [front]
**Arquivos:** `features/settings/{ServicesPanel,ServiceModal,RemoveServiceModal,useServices}.ts(x)`.

**Regras:** subir e descer mandam a lista inteira em `PUT services/order`; um pedido por vez; os botões usam `aria-disabled` nas pontas e durante o envio; o foco acompanha a linha movida e a nova posição é anunciada em `role="status"`. 409 e 404 atualizam a lista. Remover usa o `ConfirmModal`.

- [x] `lista na ordem, com repositório "—" quando vazio`; `vazio`.
- [x] `criar começa com branch base main` e `editar abre preenchido`.
- [x] `nome repetido aparece no campo`; `limite de 50 mostra a mensagem da API`.
- [x] `descer troca a ordem e mantém o foco`; `subir no primeiro não envia nada`; `dois cliques enviam um pedido só`.
- [x] `falha ao ordenar mostra o aviso e a ordem do servidor`.
- [x] `remover pede confirmação, avisa das branches e leva o foco ao título do painel`.
- [x] `carregando e falhas` do painel.
- [ ] Commit `feat(web): serviços nas configurações`.

### Tarefa 11 — Ponta a ponta [front]
**Arquivos:** `e2e/settings.spec.ts`; `docs/design/docs/` se o implementado diferir.

- [x] `criar 4 serviços e 2 ambientes, salvar uma regra e recarregar mantém tudo`.
- [x] `reordenar pelo teclado mantém o foco na linha movida` (o jsdom não reproduz a perda de foco ao mover o elemento).
- [x] `em 1280px e 375px, tela e modais sem violações do axe e sem rolagem horizontal da página`.
- [x] `e2e/projects.spec.ts` continua verde.
- [ ] Anotar no PR o tamanho do pacote antes e depois: o `re2js` entra no web pelo `rulesSchema` (a divisão por rota é da história 12).
- [ ] Commit `test(e2e): configurações do projeto`.

### Revisor e homologador
- Revisor: isolamento em todas as rotas; toda escrita travada e filtrada; SQL cru parametrizado; migração sem apagar índices; limites em todos os textos e listas.
- Homologador: fluxos pelo teclado e em 375px; regex inválida e complexa; falha de rede em cada painel; duas abas (arquivar, remover e ordenar o que a outra mudou).
