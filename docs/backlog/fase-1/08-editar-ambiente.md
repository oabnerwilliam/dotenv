# 08 — Editar ambiente

**Estado:** concluída · **Depende de:** 07 · **Spec:** §6, §7, §8 · **Tela:** `App-Drawer-Editar` (designer adapta)

Como membro, quero registrar à mão o que está em cada ambiente.

## Critérios de aceite
- [x] Editar disponível em todos os status.
- [x] Campos: uso (livre/em uso), ticket (chave, título, status no Jira), Dev, QA e, por serviço, branch e data de deploy.
- [x] Ao mudar uma branch sem informar data, o deploy assume agora.
- [x] Dev e QA aceitam texto livre, com sugestão dos membros.
- [x] Salvar atualiza card e drawer; Cancelar descarta.
- [x] Cada dado alterado fica com origem "manual".
- [x] `usoDesde` muda só quando o uso muda.
- [x] O histórico registra o que mudou, de quê para quê e por quem; salvar sem mudança não gera evento.
- [x] Se outra pessoa salvou depois da abertura do formulário, o envio é recusado com aviso, sem sobrescrever.
- [x] Texto digitado nunca muda de caixa.

## Fora de escopo
Valor detectado e "restaurar", busca no Jira. Limpar ticket, Dev e QA ao passar para livre (isso é do "Liberar", história 09).

## Plano de implementação

Conferido contra a `main` em `bb82d54` (histórias 07 e 18 mergeadas), por leitura. Caminhos do web relativos a `apps/web/src/`. Sem migração: `environments.version`, `usage_since`, `*_origin` e `environment_services` já existem, e o enum `event_type` já tem `edited`. Nada de `pendencias.md` a mover (sem itens abertos); os itens "registrado na revisão" abaixo já eram desta história.

### O que o código atual oferece (e o que falta)
| Peça | Situação |
|---|---|
| `EnvironmentView` e `environmentViewSchema` (`shared/src/board.ts`) com `version`, `usage`, `statusSince`, `ticket`, `dev`, `qa`, `services[].{branch,deployedAt,origin}` | existe; é a resposta da edição |
| `toView` + `ENVIRONMENT_VIEW_INCLUDE` (`api/src/environments/environment-view.ts`) | existe, reservado "para 08–10" |
| `version` | existe (padrão 0) e **nunca é incrementada**; esta história é a primeira |
| `ErrorCode` `VERSION_CONFLICT` e o mapeamento para 409 (`error.filter.ts`) | existem; nenhum código novo |
| `eventDataSchema` (`shared/src/events.ts`) | só tem `environment_created` e `environment_archived`: **falta `edited`** |
| `EventsService.record(tx, ...)` | existe; recebe o `EventData` |
| `EnvironmentsService.write` (projeto travado por `lockProject`) | existe, privado; o callback recebe só o `projectId` |
| `PATCH /projects/:project/environments/:env` (cadastro, 06) | existe; não mexe em `version` nem gera evento (comentado no código). A edição vai em rota separada |
| `acaoParser` em `lib/urlState.ts` | **não existe** (só `destaqueParser`); é criado aqui e estendido por 09 e 10 |
| `EnvironmentDrawer` | sem `footer`; o `Drawer` já aceita `footer` |
| `useMembers()` (`GET /members`, aberto a membros) | existe; fonte das sugestões de Dev e QA (só o nome) |
| `optionalTextSchema` (`shared/src/settings.ts`) | existe, **não exportado**; serve às chaves e títulos (apara, `TEXT_PATTERN`, vazio vira `null`) |
| `e2e/support/seed.ts` | existe (`seedProject`, `archiveEnvironment`); falta um auxiliar para "outra pessoa editou" |
| `datetime-local`, `useFieldArray` | nada ainda no web |

### Decisões
Tomadas no planejamento, a confirmar quando marcadas "(usuário)".

| # | Assunto | Decisão e base |
|---|---|---|
| D1 | Onde fica o formulário | Dentro do drawer, no lugar do corpo (como o desenho `App-Drawer-Editar`), com Salvar/Cancelar no rodapé. Estado em `?acao=editar` (nuqs). Para o `?acao` não encher o histórico nem carregar para outro ambiente: grava com `history: 'replace'` e é removido ao fechar o drawer e ao voltar ao board (testes abaixo). |
| D2 | Onde fica o botão Editar | Só no rodapé do drawer, em todos os status (COMPONENTS.md). O card não ganha botão (o `actions` do `EnvCard` é de 09 e 10). Nesta história o rodapé tem só "Editar"; 09 e 10 acrescentam os outros. |
| D3 | Reservado e bloqueado | O campo "uso" do formulário grava o `usage` que fica por baixo; o status exibido não muda (spec §7: Editar só alterna livre/em uso). O desenho avisa isso quando o ambiente está reservado ou bloqueado. |
| D4 | "Deploy novo" na regra "branch mudou sem data" | Vale quando a data enviada é o mesmo instante da que já estava gravada. A regra roda em função pura de `shared`, antes de comparar. Branch apagada leva `deployedAt` a `null`, mesmo que a data tenha sido enviada. |
| D5 | Serviços que o corpo não cita | Ficam como estão. O formulário sempre envia todos. |
| D6 | Versão velha sem mudança nenhuma | Também é recusada (409). A conferência da versão vem antes da comparação. |
| D7 | Salvar sem mudança | 200 com o ambiente atual, sem gravar, sem evento e sem mudar a versão. |
| D8 | Esc, X e scrim com o formulário aberto | **Decidido pelo usuário:** com alteração não salva, perguntam "Descartar alterações?" ("Continuar editando" / "Descartar"); sem alteração, fecham direto. Cancelar descarta sem perguntar. Fechar durante o envio segue a mesma regra e o pedido continua; se salvar com o aviso aberto, vale o sucesso e o foco vai a "Editar". |
| D9 | Data de deploy no futuro | Aceita (é registro manual; nada na spec a proíbe). |

### Decisões em aberto
1. ~~Esc/scrim descarta sem perguntar~~ — **decidido em 2026-12-01: perguntar antes de descartar** (D8).
2. (usuário) **Passar para "livre" pelo formulário não limpa ticket, Dev e QA** (a spec só limpa no "Liberar"). Recomendação: não limpar; editar é literal, e a pessoa pode apagar os campos.

### Contratos

**Rota:** `PATCH /projects/:project/environments/:env/details`, admin e membro. Corpo `editEnvironmentSchema`, resposta 200 `environmentViewSchema` (o ambiente já com tudo recalculado).

| Situação | Resposta |
|---|---|
| ok, com mudança | 200, `version + 1`, um evento `edited` |
| ok, sem mudança (D7) | 200, mesma `version`, nenhum evento |
| corpo inválido (texto longo, mais de 50 serviços, `serviceId` repetido, data inválida, `version` ausente) | 400 `VALIDATION` com `fields` |
| `serviceId` que não é do projeto | 400 `VALIDATION`, `fields: { 'services.N.serviceId': 'Serviço não encontrado neste projeto.' }`; nada é gravado |
| `version` diferente da atual | 409 `VERSION_CONFLICT` "Outra pessoa alterou este ambiente."; nada é gravado |
| projeto ou ambiente inexistente, arquivado ou de outra equipe; slug inválido | 404 |

`packages/shared/src/` (exportar em `index.ts`):
```ts
// text.ts (novo): `optionalTextSchema` e `textMessages`, tirados de settings.ts (que passa a importá-los)

// events.ts: o `Change` mora aqui para evitar ciclo (board.ts já importa events.ts)
changeSchema = { field: 'usage'|'ticketKey'|'ticketTitle'|'ticketJiraStatus'|'dev'|'qa'|'branch'|'deployedAt',
                 service?: string,                    // nome do serviço, só em branch e deployedAt
                 from: string|null, to: string|null } // usage: 'free'|'in_use'; datas em ISO UTC
eventDataSchema += { type: 'edited', changes: Change[] }

// environment-edit.ts (novo)
editEnvironmentSchema = {
  version: int ≥ 0, usage: 'free'|'in_use',
  ticket: { key: ≤40|null, title: ≤200|null, jiraStatus: ≤40|null },   // optionalTextSchema: apara; vazio vira null
  devName: ≤80|null, qaName: ≤80|null,
  services: { serviceId: guid, branch: ≤200|null, deployedAt: iso datetime|null }[] ≤ SERVICE_LIMIT,
                                                                       // sem serviceId repetido (refine)
}
resolveDeploys(before: EnvironmentView, input: EditEnvironment, now: Date): EditEnvironment  // pura (D4)
diffEnvironment(before: EnvironmentView, input: EditEnvironment): Change[]                  // pura
```
Regras de `diffEnvironment`: vazio e `null` são iguais; só entra o que mudou; a ordem é uso, ticket (chave, título, status), Dev, QA e, por serviço na ordem do projeto, branch e depois data (nome do serviço em `service`); datas comparadas pelo instante, não pelo texto; o texto nunca muda de caixa. Serviço do corpo que não está em `before.services` é ignorado (a API já o recusou).

`resolveDeploys`: por serviço, branch vazia → `deployedAt: null`; branch mudou e a data enviada é o mesmo instante da gravada (ou ambas `null`) → `now.toISOString()`; senão vale a data enviada.

Regras da API (dentro da transação com o projeto travado, nesta ordem): achar o ambiente ativo do projeto (404) → conferir `version` (409) → validar os `serviceId` contra os serviços do projeto (400) → `toView` do estado atual → `resolveDeploys` → `diffEnvironment` → sem mudança, devolver o atual → `updateMany where { id, projectId, archivedAt: null, version }` com `version: { increment: 1 }`, as colunas alteradas e a origem `manual` do grupo alterado (`usageOrigin`, `ticketOrigin`, `devOrigin`, `qaOrigin`; `branchOrigin` na linha do serviço), `usageSince = now` **só se o uso mudou**; contagem 0 → 409 `VERSION_CONFLICT` → `upsert` em `environment_services` só dos serviços alterados (branch apagada mantém a linha, com `branch` e `deployedAt` nulos) → `events.record(tx, { type: 'edited', changes })` com `actorId` e `occurredAt = now` → reler com `ENVIRONMENT_VIEW_INCLUDE` e devolver `toView`. Ticket com os três campos vazios sai como `null` (já é o que `toView` faz). Hora pelo `Clock`.

### Arquivos

**Back**
| Arquivo | Responsabilidade |
|---|---|
| `packages/shared/src/text.ts` (novo) | `optionalTextSchema` e `textMessages`, movidos de `settings.ts` |
| `packages/shared/src/settings.ts` | passa a importar de `text.ts` (sem mudar comportamento) |
| `packages/shared/src/events.ts` | `changeSchema`, `Change` e o tipo `edited` em `eventDataSchema` |
| `packages/shared/src/environment-edit.ts` (novo) | schema, `resolveDeploys`, `diffEnvironment` e tipos |
| `packages/shared/src/index.ts` | exportações |
| `packages/shared/src/__tests__/{environment-edit,events}.test.ts` | testes do contrato e das funções |
| `apps/api/src/environments/environments.service.ts` | `editDetails(actor, projectSlug, slug, input)`; `write` passa o projeto inteiro ao callback (`work(tx, projectId, project)`), sem mudar quem já o usa |
| `apps/api/src/environments/environments.controller.ts` | `@Patch(':env/details')` com `ZodValidationPipe(editEnvironmentSchema)` |
| `apps/api/test/environment-edit.int-spec.ts` (novo) | integração da rota |

**Design**
| Arquivo | Responsabilidade |
|---|---|
| `docs/design/screens/App-Drawer-Editar.html` e variações | formulário adaptado (ver Tarefa 3) |
| `docs/design/docs/{SCREENS,COMPONENTS}.md`, `docs/design/index.html` | textos, nomes acessíveis, foco, estados e o rodapé do drawer |

**Front**
| Arquivo | Responsabilidade |
|---|---|
| `lib/urlState.ts` | `acaoParser` (`parseAsStringLiteral(['editar'])`, `shallow: false`); 09 e 10 acrescentam valores |
| `lib/tempo.ts` | `toLocalInput(iso)` e `fromLocalInput(texto)` (ISO UTC ↔ `datetime-local`) |
| `features/environment/EditForm.tsx` (novo) | React Hook Form, `zodResolver(editEnvironmentSchema)`, `useFieldArray` nos serviços, `datalist` de Dev e QA com `useMembers()`; `defaultValues` na montagem (não usar `values`); aviso de conflito com "Recarregar" |
| `features/environment/useEditEnvironment.ts` (novo) | `useMutation` do `PATCH .../details`; no sucesso grava o ambiente devolvido no cache do board e pede a lista de novo; erro de campo vai ao formulário com `applyApiErrors`; `VERSION_CONFLICT` não fecha nada |
| `features/environment/EnvironmentDrawer.tsx` | rodapé com "Editar" (e "Salvar"/"Cancelar" no modo edição), título "· editando informações", troca o corpo pelo formulário, linha `role="status"` "Ambiente salvo." |
| `features/board/BoardPage.tsx` | lê `?acao`; só abre a edição com o drawer aberto; tira `acao` do endereço ao fechar o drawer e no aviso de ambiente não encontrado |
| `test/board.ts` | handler do `PATCH .../details` para os testes |
| `lib/queryKeys.ts` | sem mudança (usa `board`) |
| `vitest.config.ts` (web) | `TZ` fixo (`America/Sao_Paulo`) para os testes de data local |
| `e2e/support/seed.ts` | `editEnvironmentBehindTheScenes(project, slug, patch)`: como se outra pessoa salvasse (muda uma coluna e `version + 1`) |
| `e2e/environment-edit.spec.ts` (novo) | ponta a ponta |

### Ordem e paralelismo
1. **designer** (Tarefa 3, parte de desenho) em paralelo com **dev-back** (Tarefas 1 e 2). A história 19 copia o aviso de conflito: o designer o documenta em `SCREENS.md` de forma reaproveitável.
2. **dev-back**: Tarefa 1 antes de tudo (contrato). Depois a 2.
3. **dev-front**: Tarefa 4, depois que o contrato (Tarefa 1) e o desenho existirem; não espera a API (testes com msw). A Tarefa 5 (e2e) precisa de tudo.
4. Testes e portões rodam um de cada vez (pouca memória; um banco de testes só).

### Tarefa 1 — Contrato e diferenças [back]
- [x] `events.test` `aceita o evento edited com as mudanças`; `recusa campo e tipo desconhecidos`.
- [x] `environment-edit.test` (schema): `aceita o corpo completo`; `apara chave, título, Dev e QA e transforma vazio em null`; `mantém a caixa digitada` (`  ac-12 ` → `ac-12`; ` Maria da Silva ` → `Maria da Silva`); `recusa mais de 50 serviços, serviceId repetido e não guid, data sem fuso, texto acima do limite e caractere de controle`; `version é obrigatória`.
- [x] `environment-edit.test` (`diffEnvironment`): `sem mudança devolve []`; `vazio e null são iguais`; `mudar o uso gera uma mudança com free/in_use`; `mudança de branch traz o nome do serviço`; `mesma data em texto diferente (…Z e …000Z) não é mudança`; `a ordem é uso, ticket, Dev, QA e serviços na ordem do projeto`; `o texto mantém a caixa`; `serviço de fora é ignorado`.
- [x] `environment-edit.test` (`resolveDeploys`): `branch trocada com a mesma data assume agora`; `branch nova sem data assume agora`; `branch trocada com data nova mantém a data`; `só a data mudou: vale a enviada`; `branch apagada zera a data, mesmo enviada`; `branch igual com data igual não muda`.
- [x] Commit `feat(shared): contrato e diferenças da edição de ambiente`.

### Tarefa 2 — API [back]
`apps/api/test/environment-edit.int-spec.ts`:
- [x] `edita uso, ticket, Dev, QA e branches e devolve o ambiente completo` (200, `version` 1, ticket/dev/qa e serviços com origem `manual`).
- [x] `usoDesde só muda quando o uso muda`: editar só o ticket mantém `statusSince`; mudar o uso o põe na hora do `Clock`.
- [x] `branch trocada sem data assume agora`; `branch trocada com data nova mantém a data`; `branch apagada zera a data`; `só a data mudou`.
- [x] `ticket com os três campos vazios sai como null`.
- [x] `um evento edited com as mudanças, o autor e o horário`; `salvar sem mudança não incrementa a versão nem gera evento` (200).
- [x] `o texto mantém a caixa e as pontas são aparadas` (registrado na 07: o ticket é aparado na entrada; ` ac-1234 ` grava `ac-1234`, e uma branch `feat/AC-1234-x` fica alinhada com ele no board).
- [x] `version velha responde 409 VERSION_CONFLICT e não grava`; `version velha sem mudança também responde 409` (D6).
- [x] `dois envios simultâneos com a mesma versão: um 200 e um 409`, com `Promise.all`; uma linha de evento e `version` 1.
- [x] `serviceId de outro projeto responde 400, sem gravar linha nem evento` (registrado na revisão da 06: o banco não impede ligar ambiente e serviço de projetos diferentes; a rota confere os dois lados, e o evento usa o `projectId` e o `environmentId` já conferidos).
- [x] `corpo inválido responde 400 com fields` (texto longo, 51 serviços, serviceId repetido).
- [x] `isolamento`: outra equipe, projeto arquivado, ambiente arquivado, ambiente de outro projeto e slug inválido → 404, sem gravar nada.
- [x] `admin e membro podem editar`.
- [x] `o board e a edição concordam`: depois da edição, `GET board` devolve o mesmo ambiente que a resposta do `PATCH`.
- [x] Registrado na revisão da 07, custo do board: com a rota gravando branches, medir `GET board` no pior caso (50 ambientes com 50 serviços e branches de 255 caracteres; padrão do projeto patológico `(?:a*b|)` e o padrão normal). Registrar os tempos no PR. Só se passar de 1 s: memorizar o ticket por texto durante a leitura do board (o mesmo texto de branch se repete entre ambientes), com um teste de teto. Sem estouro, nada a mudar.
- [x] Commit `feat(api): edição manual de ambiente`.

### Tarefa 3 — Telas [designer]
Adaptar `App-Drawer-Editar` à fase 1 (spec §8: "ganha branch e data de deploy por serviço; sem valor detectado nem restaurar"; a spec vence o desenho). Desktop e 375px, dados fictícios.
- [x] Fundo: o board e o drawer da fase 1 (hoje mostra o board antigo, registrado na 07). Cabeçalho com "Status: … · editando informações".
- [x] Remover do desenho: select de Status com quatro opções, "Detectado…", tags GitHub e Jira, "restaurar", "Editado manualmente" e a menção ao sync. Manter a nota de que o editado fica marcado como manual.
- [x] Campos: Uso (livre ou em uso, e o aviso de D3 quando o ambiente está reservado ou bloqueado); Ticket (chave em mono, título, status no Jira); Dev e QA com sugestão dos membros (e texto livre); Serviços, um bloco por serviço (nome em mono) com branch (mono) e data de deploy em horário local, com a dica de que mudar a branch sem data usa "agora".
- [x] Estados: normal; com erro de campo (texto longo); enviando ("Salvando o ambiente…", só "Salvar alterações" desativado por `aria-disabled`); falha geral (faixa "Não foi possível salvar o ambiente"); **conflito** ("Outra pessoa alterou este ambiente" com "Recarregar", mantendo o digitado, em frase reaproveitável pela história 19); projeto sem serviços; 50 serviços (rolagem); nomes e valores longos; 375px.
- [x] Rodapé do drawer com "Editar" (accent, 44px) nos quatro status e o rodapé do modo edição (Salvar alterações, Cancelar); texto "Ambiente salvo." para o leitor de tela.
- [x] `SCREENS.md`: textos, nomes acessíveis, ordem do Tab e destino do foco (ao abrir, no primeiro campo; ao salvar ou cancelar, no botão "Editar"), D8 (aviso "Descartar alterações?"). `COMPONENTS.md` e `docs/design/index.html`.
- [x] Se faltar um primitivo (campo com `datalist`, `datetime-local`), descrevê-lo em `COMPONENTS.md` sem hex solto.
- [x] Commit `docs(design): formulário de editar ambiente`.

### Tarefa 4 — Formulário [front]
**Arquivos:** os do quadro "Front" acima, exceto o e2e.
**Regras:** `defaultValues` vem do ambiente na montagem e a `version` junto; uma busca nova do board (a cada 30 s ou ao focar a aba) **não** mexe no que foi digitado. Os dados do ambiente chegam do `useBoard`. `deployedAt` guardado no formulário em ISO UTC (assim o `zodResolver` com o schema compartilhado vale sem conversão), com um campo `datetime-local` que converte com `lib/tempo`. Sugestões de Dev e QA: `<datalist>` com os nomes de `useMembers()`; sem membros carregados, o campo continua livre. Texto nunca passa por `toLowerCase()` nem `toUpperCase()`. Nome do ambiente por `<EnvName>`, branches em mono. Dois cliques em "Salvar" mandam um pedido só.

- [x] `tempo.test` `toLocalInput e fromLocalInput`: ida e volta em `America/Sao_Paulo` (`2026-11-29T12:00:00.000Z` ↔ `2026-11-29T09:00`); texto vazio → `null`; texto inválido → `null`.
- [x] `EditForm.test` `abre preenchido com os dados atuais`: uso, ticket, Dev, QA, branch e data de cada serviço; `ticket e pessoas vazios ficam em branco`.
- [x] `EditForm.test` `Dev e QA sugerem os membros e aceitam texto livre`: o `datalist` lista os nomes; digitar um nome que não está nele é enviado como digitado.
- [x] `EditForm.test` `a data digitada em horário local vai em UTC no corpo`.
- [x] `EditForm.test` `salvar manda a version da abertura e o corpo completo` e, no sucesso, o drawer mostra o novo valor, o card muda e "Ambiente salvo." é anunciado, com o foco em "Editar".
- [x] `EditForm.test` `a atualização automática não sobrescreve o formulário aberto`: digitar, a busca do board devolve outro valor (e outra `version`), o digitado continua; salvar manda a `version` da abertura.
- [x] `EditForm.test` `Cancelar descarta e volta ao detalhe, com o foco em "Editar"`; `reabrir mostra os dados salvos, não o digitado`.
- [x] `EditForm.test` `409 mostra "Outra pessoa alterou este ambiente" com "Recarregar" e mantém o digitado`; `Recarregar busca o board e recoloca os valores do servidor, com a nova version`; `Cancelar com o aviso aberto descarta`.
- [x] `EditForm.test` `erro de campo do servidor aparece no campo`; `falha geral aparece na faixa e mantém o digitado`; `enviar duas vezes manda uma só`.
- [x] `EditForm.test` `o texto mantém a caixa`: digitar `maria da Silva` e `ac-12` e conferir o corpo.
- [x] `EnvironmentDrawer.test` `Editar aparece nos quatro status`; `Editar abre o formulário e grava ?acao=editar sem empilhar o histórico`; `link direto com ?acao=editar abre o formulário`; `?acao com valor desconhecido é ignorado`.
- [x] `EnvironmentDrawer.test` `fechar o drawer tira o acao do endereço, e o card seguinte abre sem formulário`; `ambiente inexistente com ?acao volta ao board sem acao`.
- [x] `EnvironmentDrawer.test` D8: com alteração, Esc/X/scrim abrem "Descartar alterações?" (foco em "Continuar editando"; Esc ou scrim do aviso = continuar); "Descartar" fecha e perde o digitado; sem alteração fecha direto; Cancelar não pergunta; fechar durante o envio segue a regra e, se salvar com o aviso aberto, o foco vai a "Editar".
- [x] `BoardPage.test` `depois de salvar, o card muda de coluna sem perder o foco` (uso trocado na edição: livre → em uso; o foco vai ao link do card, `useRescueFocus`).
- [x] Registrado na história 07: `App-Drawer-Editar` ainda mostra o board antigo; coberto pela Tarefa 3.
- [x] Commit `feat(web): editar informações do ambiente`.

### Tarefa 5 — Ponta a ponta [front]
`e2e/environment-edit.spec.ts`, com `seedProject` (quatro serviços, ambiente em uso com a mesma branch nos quatro):
- [x] `editar a branch de um serviço mostra ⚠ 3/4 no card e no drawer`, e o histórico do banco tem um `edited` com o nome do serviço (consulta direta ao banco de testes).
- [x] `salvar o uso muda o card de coluna e cancelar não grava nada`.
- [x] `outra pessoa salvou antes: o aviso aparece, o digitado fica e Recarregar traz o dado novo` (usa `editEnvironmentBehindTheScenes`).
- [x] `em 1280px e 375px, o formulário (normal, com erro e com o aviso de conflito) sem violações do axe, alvos de 44px e sem rolagem horizontal da página`.
- [x] `e2e/board.spec.ts` continua verde.
- [x] Commit `test(e2e): editar ambiente`.

### Limites conhecidos
- O botão voltar do navegador não passa pelo aviso de descarte (`?acao` usa `replace`).
- No pior caso do board (50 ambientes × 50 serviços, 2500 branches todas diferentes e padrão de ticket patológico), a leitura ainda leva cerca de 5 s; a memorização só ajuda quando o texto se repete. Um teto de tempo por padrão mudaria o comportamento e pede decisão do usuário.
- O aviso "Descartar alterações?" não tem as linhas divisórias do desenho (cosmético; descartado na homologação).
- As sugestões de Dev e QA usam o `datalist` nativo (sem estilo próprio); se a homologação reclamar, a alternativa é um combobox próprio, que exigiria aprovação.
- O conflito só é percebido ao salvar; o formulário aberto não avisa que alguém salvou depois dele.
- A edição não limpa ticket, Dev e QA ao passar para livre.
- As gravações por serviço são sequenciais (no máximo 50 por pedido).

### Revisor e homologador
- Revisor: toda consulta filtra por `projectId` e `archivedAt: null`; nenhum `serviceId` de outro projeto chega ao banco; `version` conferida dentro da transação com o projeto travado; um evento só por mudança real; nada de `toLowerCase()`; foco nunca no `body`; `?acao` nunca vaza para outro ambiente.
- Homologador: editar nos quatro status (reservado e bloqueado só pela vitrine e por dados no banco); duas abas editando o mesmo ambiente; teclado; 375px; fuso diferente do de Brasília (a data exibida e a gravada); membro sem conta digitado em Dev e QA.

## Decisões do usuário (2026-12-01)
- **Fechar com o formulário aberto:** Esc, X ou clique no scrim, havendo alteração não salva, **pergunta antes de descartar** ("Descartar alterações?", com "Continuar editando" e "Descartar"). Sem alteração, fecha direto. O "Cancelar" descarta sem perguntar. O designer desenha o aviso; o dev-front implementa e testa (com e sem alteração, foco e Esc).
- **Passar para "livre" pelo formulário não limpa** ticket, Dev e QA (só o "Liberar", história 09, limpa).
