# 04 — Membros e convites

**Estado:** concluída · **Depende de:** 03, 05 (feita antes desta) · **Spec:** §5 (papéis) · **Rota:** `/equipe/membros` · **Tela nova: designer primeiro**

Como admin, quero convidar colegas por e-mail para que entrem aos poucos.

## Critérios de aceite
- [x] A lista mostra membros (nome, e-mail, papel) e convites pendentes.
- [x] Admin convida por e-mail, escolhendo o papel.
- [x] E-mail com maiúsculas ou espaços funciona no primeiro login.
- [x] Convidar quem já é membro ou já tem convite mostra erro no campo.
- [x] No primeiro login, o convite vira vínculo e some dos pendentes.
- [x] Admin cancela convite e remove membro, com confirmação.
- [x] Membro removido perde o acesso na requisição seguinte.
- [x] O último admin não pode ser removido nem rebaixado.
- [x] Membro comum vê a lista sem as ações, e a API as recusa com 403.
- [x] A tela deixa claro que nenhum e-mail é enviado.

## Fora de escopo
Envio de e-mail, várias equipes por pessoa.

## Riscos vindos da revisão da 03 (tratar no plano)
- `GET /me` responde 500 para sempre quando o e-mail verificado já pertence a outro `User` (`apps/api/src/me/save-user.ts`). Passa a ser alcançável quando houver remoção de membro. Em `team.service.ts`, a mesma colisão apareceria como "A equipe já foi criada".
- O `nameSchema` recusa caracteres de controle e invisíveis desde a 05. Falta o nome vindo do Google, que não passa por ele: tratar antes de mostrá-lo a outros membros.

## Plano de implementação

Conferido contra a branch `feat/04-membros-e-convites` (base `2863e29`) em 2026-11-28. Convenções: `docs/superpowers/plans/2026-11-26-env-fase1-convencoes.md`.

**Pré-requisitos:** Docker Desktop em execução e só este Supabase local ligado.

**Ordem:** T0 (designer) e T1 (`shared`) primeiro. Depois o back (T2, T3, T4, em sequência) em paralelo com o front (T5, T6, T7, em sequência; precisa do T0). T8 (e2e) fecha.

### Ponto de partida no código
- **Sem migração.** `User`, `Membership` e `Invite` já existem, com o índice único parcial de convite pendente `(team_id, email)`. `rls.int-spec` não muda.
- `GET /me` já aceita o convite (`MeService.acceptInvite`), com a reivindicação `updateMany ... status: 'pending'` antes do vínculo.
- API: reaproveitar `AppError` (com `fields`), `ZodValidationPipe`, `ErrorFilter`, `@AdminOnly()`, `@CurrentMember()`, o `TeamGuard` global (consulta o vínculo a cada requisição), `createApp`, `createTestAuth`, `createIdentityStub`, `resetDb`, `createTwoTeams()`. O código `STATE_CHANGED` já existe.
- `shared`: `roleSchema`, `normalizeEmail` (`auth.ts`) e `nameSchema` (`team.ts`).
- Web: a casca (`AppShell`), `PageHeader`, a rota `/equipe/membros` (hoje com `MembersPlaceholderPage`) e o item "Membros" do `TeamMenu` já existem. Reaproveitar `Modal`, `Field`, `Select`, `Button`, `Banner`, `Tag`, `Avatar`, `Skeleton`, `apiFetch`, `applyApiErrors`, `queryKeys`, `useMember`, `TERMO_EQUIPE`.
- Nenhuma dependência nova. nuqs continua de fora (sem estado de URL aqui).
- Testes que mudam: `app/layout/__tests__/TeamMenu.test.tsx` (espera "Em breve") e `ProjectSelect.test.tsx` (abre `/equipe/membros`, que passa a chamar `GET /members`). `e2e/projects.spec.ts` só confere o `h1` "Membros" e continua valendo.

### Decisões técnicas do plano
- **(D1) Colisão de contas** ([ADR 0003](../../adr/0003-conta-e-email-em-pessoas-diferentes.md)): quando o e-mail verificado está num `User` e o `supabaseId` do token em outro, vale o do e-mail. O outro (sem vínculo) é desligado da conta recebendo um `supabaseId` aleatório. Sem migração.
- **(D2) Nome do Google:** `sanitizeName` em `shared`, aplicado ao ler o token (grava limpo) e na resposta de `GET /members` (cobre linhas antigas).
- **(D3) Sem foto na lista:** `GET /members` **não** devolve `avatarUrl` (muda o contrato previsto antes). A URL é editável pela própria pessoa, e carregá-la no navegador dos outros revelaria o IP deles a um endereço qualquer. Nenhum critério pede foto: o `Avatar` mostra iniciais.
- **(D4) Trava da equipe:** `SELECT ... FOR NO KEY UPDATE` na linha de `teams`, **primeira instrução** da transação, em convidar, cancelar, mudar papel, remover **e também no aceite do convite**. Sem a trava no aceite há convite pendente para quem acabou de virar membro e risco de deadlock. `NO KEY` (e não `FOR UPDATE`, como no plano anterior) porque continua excluindo as outras travas iguais sem bloquear a conferência de chave estrangeira de gravações alheias.
- **(D5) Quem age é conferido de novo dentro da trava:** se perdeu o vínculo ou o papel enquanto esperava, recebe 403 (mesmas mensagens do `TeamGuard`). Por isso, em remoções cruzadas a perdedora recebe 403; o 409 de último admin acontece quando a pessoa age sobre si mesma.
- **(D6) Remover também cancela** os convites pendentes para o e-mail da pessoa removida, na mesma transação, para ela não voltar sozinha no próximo `/me`.
- **(D7) Mudar papel tem botão na tela** ("Tornar admin" / "Tornar membro"), só para admin, com confirmação. Sem isso o `PATCH` e a regra de rebaixamento não seriam alcançáveis, e o último admin não teria como passar o papel.
- **(D8) Admin pode remover ou rebaixar a si mesmo** se houver outro admin; a confirmação avisa o efeito.
- **(D9) Perda de acesso no front:** qualquer resposta `NOT_INVITED` ou `FORBIDDEN` faz o app consultar o `/me` de novo; o guard de rota leva a `/sem-permissao` ou a tela esconde as ações.

### Contratos (`packages/shared`)
`src/members.ts` (novo, exportado no `index.ts`):
```ts
// Entrada
inviteEmailSchema = z.string().transform(normalizeEmail).pipe(/* obrigatório, máx. 254, formato de e-mail */)
inviteSchema = z.object({ email: inviteEmailSchema, role: roleSchema })   // POST /invites
updateMemberSchema = z.object({ role: roleSchema })                       // PATCH /members/:id
// Saída
memberSchema = z.object({ id, userId, name, email: z.string(), role: roleSchema })   // id = id do vínculo
pendingInviteSchema = z.object({ id, email: z.string(), role: roleSchema, createdAt: z.iso.datetime() })
membersSchema = z.object({ members: z.array(memberSchema), invites: z.array(pendingInviteSchema) })
type InviteInput, UpdateMemberInput, Member, PendingInvite, Members
```
`InviteInput` é a saída do schema; o formulário usa `z.input<typeof inviteSchema>` como tipo dos valores. Mensagens: "Informe o e-mail.", "Informe um e-mail válido.", "O e-mail pode ter no máximo 254 caracteres.", "Escolha o papel." Conferir a API do Zod 4 nos `.d.ts` instalados (o `.pipe` depois do `transform` é necessário: `z.email().trim()` validaria antes de aparar).

`src/team.ts`: `sanitizeName(value: string): string` — troca `\p{Cc}`, `\p{Zl}`, `\p{Zp}` por espaço, remove `\p{Cf}`, junta espaços repetidos e apara. Pode devolver `''`. Não corta o tamanho.

| Rota | Quem | Sucesso | Erros próprios |
|---|---|---|---|
| `GET /members` | membro | 200 `Members` | — |
| `POST /invites` (`inviteSchema`) | admin | 201 `PendingInvite` | 400 `VALIDATION` (`fields.email`, `fields.role`), 409 `CONFLICT` (`fields.email`) |
| `DELETE /invites/:id` | admin | **200** `PendingInvite` cancelado | 404 `NOT_FOUND`, 409 `STATE_CHANGED` (já aceito) |
| `PATCH /members/:id` (`updateMemberSchema`) | admin | 200 `Member` | 400 `VALIDATION` (`fields.role`), 404, 409 `CONFLICT` (último admin) |
| `DELETE /members/:id` | admin | **200** `Member` removido | 404, 409 `CONFLICT` (último admin) |

Todas: 401 `UNAUTHENTICATED`, 403 `NOT_INVITED`, 429 `RATE_LIMITED`; as de admin, 403 `FORBIDDEN`. Nenhum código novo. Os `DELETE` devolvem o item (e não 204) porque o `apiFetch` exige corpo.

Mensagens (na `message`; as de convite repetidas também em `fields.email`):
- "Essa pessoa já faz parte da equipe."
- "Já existe um convite pendente para este e-mail."
- "A equipe precisa de pelo menos um admin. Torne outra pessoa admin antes."
- "Membro não encontrado." · "Convite não encontrado."
- "Este convite já foi aceito. A pessoa agora aparece entre os membros."

### T0 — Desenho [designer]
**Arquivos:** `docs/design/screens/App-Equipe-Membros*.html` (a provisória `App-Equipe-Membros.html` vira a tela de verdade), `docs/design/index.html`, `docs/design/docs/{SCREENS,COMPONENTS}.md`. Desktop e 375px, só componentes e tokens existentes.
- [x] Visão de admin: formulário de convite (e-mail; `Select` "Papel", padrão "Membro"), lista de membros (iniciais, nome, e-mail, `Tag` do papel, marca "você" na própria linha, ações "Tornar admin"/"Tornar membro" e "Remover") e lista de convites pendentes (e-mail, papel, data, "Cancelar convite"). Alvos ≥ 44px; nomes acessíveis das ações identificam a pessoa.
- [x] Aviso permanente "Nenhum e-mail é enviado; avise a pessoa." junto ao formulário e confirmação após convidar.
- [x] Formulário: erro no campo (formato e os dois 409), enviando, erro geral.
- [x] Confirmações: cancelar convite, remover outra pessoa, remover a si mesmo, mudar papel (incluindo o próprio rebaixamento); enviando e falha dentro do modal (último admin, convite já aceito).
- [x] Visão de membro comum (sem formulário nem ações), sem convites pendentes, carregando, falha ao carregar (com "Tentar de novo"), falha ao atualizar, nomes e e-mails longos.
- [x] `SCREENS.md`: rota, artboards, textos e destino do foco; retirar o marcador de Membros.
- [x] Commit `docs(design): tela de membros e convites`.

### T1 — Contratos em `shared` [back]
**Arquivos:** `src/members.ts` (novo), `src/team.ts` (`sanitizeName`), `src/index.ts`, `src/__tests__/{members,team}.test.ts`.
- [x] `members.test` `inviteSchema normaliza o e-mail antes de validar`: `'  Ana@Acme.Example '` vira `'ana@acme.example'`.
- [x] `members.test` `inviteSchema recusa e-mail vazio, inválido e longo demais`: caminho `email`, com a mensagem de cada caso.
- [x] `members.test` `inviteSchema e updateMemberSchema recusam papel desconhecido`: caminho `role`.
- [x] `members.test` `membersSchema descarta campos a mais`: `supabaseId` e `avatarUrl` não passam.
- [x] `team.test` `sanitizeName remove controle e invisíveis sem colar palavras`: `'Ana\nSouza'` → `'Ana Souza'`; `U+202E` e `U+200B` somem; só invisíveis → `''`; acentos e emoji simples ficam.
- [x] Commit `feat(shared): contratos de membros e convites`.

### T2 — Riscos da 03: contas e nomes [back]
**Arquivos:**
- `apps/api/src/me/save-user.ts`: busca pelo e-mail e pela conta; se forem linhas diferentes, primeiro troca o `supabaseId` da linha da conta por `randomUUID()` (só se ela não tiver vínculo, filtro na própria gravação) e depois atualiza a do e-mail (D1);
- `apps/api/src/team/team.service.ts`: no `P2002`, responde "A equipe já foi criada." **só** se a equipe principal existir; senão relança (500 registrado no log). Não depender do formato de `error.meta`;
- `apps/api/src/auth/token-verifier.ts`: `displayName` passa por `sanitizeName` antes do corte em 120;
- testes: `apps/api/test/{me,team}.int-spec.ts`, `apps/api/src/auth/__tests__/token-verifier.spec.ts`.

- [x] `me.int-spec` `e-mail e conta em pessoas diferentes: entra com a do e-mail`: `User` A (conta S, e-mail antigo) e `User` B (convidado, outra conta), convite pendente; `GET /me` com S → 200 `member` com o id de B; A continua existindo, com outro `supabaseId`; um só vínculo; segunda chamada responde igual.
- [x] `me.int-spec` `a pessoa desligada da conta volta a usar o e-mail antigo`: depois do caso acima, outra conta com o e-mail de A e convite pendente entra reaproveitando A.
- [x] `team.int-spec` `o dono com e-mail e conta em linhas diferentes cria a equipe`: 201, não 409.
- [x] `team.int-spec`: o teste `violação de unicidade vira CONFLICT...` muda para `unicidade sem equipe principal não vira "já foi criada"`: 500 `INTERNAL` e nada gravado (o caso só existe em teste, com equipe não principal de mesmo slug). O teste das 5 requisições simultâneas continua com um 201 e quatro 409.
- [x] `token-verifier.spec` `limpa o nome do Google`: controle e invisíveis saem; `full_name` só com invisíveis cai em `name` e depois em "Sem nome".
- [x] Commit `fix(api): colisão de contas no acesso e nome do Google`.

### T3 — Membros e convites [back]
**Arquivos:**
- `apps/api/src/members/members.module.ts`, `members.controller.ts` (as cinco rotas; `@AdminOnly()` nas quatro de escrita; `@HttpCode(200)` não é necessário em `PATCH`/`DELETE`; `teamId` e quem age só de `@CurrentMember()`);
- `apps/api/src/members/members.service.ts`: `list(teamId)`, `invite(actor, input)`, `cancelInvite(actor, id)`, `updateRole(actor, id, input)`, `remove(actor, id)`. As escritas passam por um auxiliar privado que abre a transação (a trava e a reconferência de quem age entram na T4, guiadas pelos testes de disputa). Respostas montadas campo a campo; id que não é UUID → 404 antes do banco;
- `apps/api/src/app.module.ts`: registrar o módulo;
- `apps/api/test/members.int-spec.ts`.

`list`: membros por nome (`localeCompare` pt-BR, desempate pelo e-mail), com `sanitizeName(name) || 'Sem nome'`; convites `pending` por `createdAt`, `id`. `AuthModule` e `me` não mudam aqui.

- [x] `GET /members devolve membros e convites pendentes só da própria equipe`: membro comum e admin recebem 200; cancelados e aceitos não aparecem; nada da equipe B; resposta sem `supabaseId` nem `avatarUrl` (comparar o corpo com o `membersSchema.parse`).
- [x] `GET /members limpa nomes já gravados`: `User` com nome contendo `U+202E` sai limpo.
- [x] `admin convida e o e-mail é salvo normalizado`: `' Ana@Acme.Example '` → 201, `ana@acme.example`, `invitedById` de quem chamou.
- [x] `o convidado com maiúsculas e espaços entra no primeiro login`: `POST /invites` → `GET /me` → `member` com o papel escolhido; o convite some do `GET /members` e a pessoa aparece.
- [x] `convidar membro ou convite pendente responde 409 com fields.email` (também variando maiúsculas).
- [x] `reconvidar depois de cancelar funciona`.
- [x] `membro comum recebe 403 FORBIDDEN nas quatro rotas de escrita` e nada muda no banco.
- [x] `ids de outra equipe, inexistentes ou malformados respondem 404` em `DELETE /invites/:id`, `PATCH` e `DELETE /members/:id`; dados da equipe B intactos; convidar um e-mail que só existe na B não revela nada dela (201).
- [x] `cancelar convite aceito responde 409 STATE_CHANGED; cancelado, 404`.
- [x] `admin muda o papel e vale na requisição seguinte`.
- [x] `membro removido perde o acesso na requisição seguinte`: 403 `NOT_INVITED`; `GET /me` → `not_invited`; o `User` permanece.
- [x] `remover cancela o convite pendente do mesmo e-mail` (D6).
- [x] `convidar de novo quem foi removido devolve o acesso e reaproveita o User`.
- [x] `remover ou rebaixar o último admin responde 409` e nada muda; `PATCH` do último admin para `admin` responde 200.
- [x] Commit `feat(api): membros e convites`.

### T4 — Concorrência [back]
**Arquivos:**
- `apps/api/src/common/lock-team.ts` (novo): `lockTeam(tx, teamId)` com `$queryRaw` parametrizado, `FOR NO KEY UPDATE` (D4);
- `apps/api/src/members/members.service.ts`: o auxiliar de escrita chama `lockTeam` primeiro e depois confere que quem age ainda é admin (D5);
- `apps/api/src/me/me.service.ts`: `lockTeam` como primeira instrução da transação de `acceptInvite`;
- `apps/api/src/auth/access-errors.ts` (novo, acrescentado na implementação): as duas recusas 403, para o `TeamGuard` e a reconferência dentro da trava não repetirem as mensagens;
- `apps/api/test/support/hold-team-lock.ts` (novo, exporta `raceUnderTeamLock`), `apps/api/test/members.int-spec.ts`.

O auxiliar de teste abre uma conexão `pg` própria, trava a linha da equipe, espera (por `pg_stat_activity.wait_event_type = 'Lock'`) até as N requisições estarem paradas e então solta. Assim a disputa acontece de verdade; sem a trava no código, a espera falha. Soltar em menos de 2,5 s (`statement_timeout` da API) e sempre num `finally`.

- [x] `duas remoções cruzadas entre dois admins deixam um`: um 200 e um 403; exatamente um admin.
- [x] `dois admins removendo ou rebaixando a si mesmos deixam um`: um 200 e um 409; exatamente um admin.
- [x] `dois convites simultâneos para o mesmo e-mail`: um 201 e um 409 com `fields.email`; um só pendente.
- [x] `aceite e cancelamento simultâneos terminam coerentes`: nunca 500; ou (cancelamento 200, `/me` `not_invited`, sem vínculo) ou (409 `STATE_CHANGED`, `/me` `member`, convite `accepted`). Não depender de quem chega primeiro.
- [x] `aceite e novo convite simultâneos não deixam pendente para membro`: o `POST` responde 409; nenhum convite `pending`.
- [x] O teste existente `duas chamadas simultâneas...` (`me.int-spec`) continua verde.
- [x] Commit `feat(api): trava da equipe contra disputas de membros e convites`.

### T5 — Base do front [front]
**Arquivos:**
- `lib/queryClient.ts`: `QueryCache` e `MutationCache` com `onError` que invalida `['me']` em `ApiError` `NOT_INVITED` ou `FORBIDDEN` (D9);
- `lib/mutations.ts` (novo): `displayError` e `withBody`, saídos de `features/projects/useProjectMutations.ts`;
- `components/ui/ModalFooter.tsx` (novo): o `ProjectModalFooter` renomeado; ajustar os três modais de projeto;
- `lib/__tests__/queryClient.test.ts`, `components/ui/__tests__/ModalFooter.test.tsx`.

- [x] `queryClient.test` `NOT_INVITED e FORBIDDEN em consulta ou mutação pedem o /me de novo`; outros erros não.
- [x] `ModalFooter.test` `mostra a ação, Cancelar e a situação em role="status"`.
- [x] Testes de projetos continuam verdes sem mudar asserções.
- [x] Commit `refactor(web): apoio de mutações compartilhado e reação à perda de acesso`.

### T6 — Tela: lista e convite [front]
**Arquivos:**
- `lib/queryKeys.ts`: `members(userId)`;
- `features/members/useMembers.ts` (consulta), `useMemberMutations.ts` (convidar; `networkMode: 'always'`, atualiza a lista e o `/me`);
- `features/members/MembersPage.tsx` (cabeçalho, estados de carregamento e falha, decide as ações por `useMember().role`);
- `features/members/InviteForm.tsx` (`useForm` com `zodResolver(inviteSchema)`, `Controller` no `Select`, erros por `applyApiErrors`);
- `features/members/MemberList.tsx`, `InviteList.tsx`, `roles.ts` (rótulos "Admin" e "Membro");
- `app/router.tsx`: trocar o elemento; apagar `MembersPlaceholderPage.tsx`;
- `test/members.ts` (API de membros de mentira) e resposta padrão de `GET /members` em `test/server.ts`;
- `features/members/__tests__/{MembersPage,InviteForm}.test.tsx`; ajustar `TeamMenu.test.tsx`.

- [x] `MembersPage.test` `mostra membros com nome, e-mail e papel, e os convites pendentes`; sem pendentes, o texto do design.
- [x] `MembersPage.test` `membro comum vê as duas listas sem formulário nem ações`.
- [x] `MembersPage.test` `falha ao carregar mostra Banner e "Tentar de novo" recupera`; falha ao atualizar mantém os dados.
- [x] `MembersPage.test` `403 NOT_INVITED na lista leva a "sem permissão"`.
- [x] `InviteForm.test` `admin convida, envia o e-mail normalizado e vê o pendente`; o campo é limpo e recebe o foco.
- [x] `InviteForm.test` `e-mail inválido mostra erro sem chamar a API`.
- [x] `InviteForm.test` `409 aparece no campo E-mail` (membro e convite pendente).
- [x] `InviteForm.test` `diz que nenhum e-mail é enviado`, também na descrição acessível do campo e na confirmação (`role="status"`).
- [x] `InviteForm.test` `erro sem campo aparece em Banner e mantém o digitado`; durante o envio o botão fica desativado.
- [x] `TeamMenu.test`: "Membros" leva à página, com `h1` e lista, dentro da casca.
- [x] Commit `feat(web): lista de membros e convite`.

### T7 — Tela: cancelar, remover e mudar papel [front]
**Arquivos:** `features/members/{CancelInviteModal,RemoveMemberModal,ChangeRoleModal}.tsx`, `useMemberMutations.ts`, `MembersPage.tsx` (o estado do modal aberto fica na página, para o modal sobreviver quando a linha some), `features/members/__tests__/MemberActions.test.tsx`.

- [x] `cancelar convite pede confirmação`: nada é enviado antes; Cancelar e Esc devolvem o foco ao botão; confirmar tira da lista.
- [x] `remover membro pede confirmação` e depois tira da lista; o foco vai a um título que continua na tela (definido no `SCREENS.md`), não ao `body`.
- [x] `mudar papel pede confirmação e atualiza a Tag`.
- [x] `409 do último admin aparece em Banner` no modal (remover e rebaixar), que continua aberto.
- [x] `404 ou 409 de estado mudado mostra o Banner e atualiza a lista`.
- [x] `rebaixar a si mesmo esconde as ações`; `remover a si mesmo leva a "sem permissão"` (textos de confirmação próprios).
- [x] Commit `feat(web): cancelar convite, remover e mudar papel`.

### T8 — Ponta a ponta [front]
**Arquivos:** `e2e/members.spec.ts` (dois contextos de navegador: dona e convidada; `resetDb` antes de cada teste).
- [x] `convite ponta a ponta`: a dona cria a equipe e convida com maiúsculas → a convidada entra, vê a lista sem ações → para a dona, o pendente virou membro → a dona remove com confirmação → a convidada, navegando dentro do app (sem recarregar), cai em "sem permissão"; recarregar mantém.
- [x] `membros é acessível`: `expectAccessibleScreen` na visão de admin e de membro, erro no campo e cada modal; `expectNoHorizontalScroll` em 375px e 320px com nome e e-mail longos.
- [x] `o foco não se perde durante o envio nem depois de uma falha` e `remover a si mesmo leva a "sem permissão", com o foco no título` (acrescentados na implementação).
- [x] Correção achada pelo e2e: no navegador, o botão principal desativado jogava o foco no `body`, fora do modal. `components/ui/ModalFooter.tsx` passa o foco ao botão de desistir (vale também para os modais de projeto), com teste em `ModalFooter.test`.
- [x] Commit `test: convite ponta a ponta`.

### Limites conhecidos (registrar no PR, não implementar)
- Quem é membro e tem a conta **recriada** no Supabase cai em "sem permissão" (já era assim na 03: só o convite religa pelo e-mail, e agora não se convida um membro). A saída é outro admin remover e convidar de novo. A spec §5, passo 3, diz que o e-mail de um membro também é aceito: divergência a tratar numa história própria.
- Quem é membro e **troca o e-mail** no Google continua com o antigo na lista; um convite para o novo fica pendente até ser cancelado.
