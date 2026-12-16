# Fase 4 — equipes abertas: design

**Estado:** aprovada em 2026-12-15, com um passo do usuário pendente (Google em produção, só para ligar a abertura) · **Data:** 2026-12-15 · **Origem:** pedido do usuário em 2026-12-14; decisões de 2026-12-15 · **Spec afetada:** fase 1, "Autenticação e acesso" (itens 3 a 5) e o fora de escopo "cadastro aberto de empresas" · **Histórias:** [01a](../../backlog/fase-4/01a-isolamento-e-spec.md), [01b](../../backlog/fase-4/01b-criar-equipe-aberta.md), [01c](../../backlog/fase-4/01c-entrar-em-equipe.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md)

## Intenção

Hoje o app serve **uma equipe só, fechada por convite**: quem não foi convidado vê "Você não tem acesso a esta equipe", e só o `OWNER_EMAIL` cria a equipe. A fase 4 abre a entrada: qualquer pessoa com conta Google que entre sem equipe escolhe entre **entrar em uma equipe** e **criar a sua**.

## Objetivos

1. Quem entra sem equipe vê uma tela com as duas opções.
2. Qualquer pessoa pode criar uma equipe (e vira admin), protegida por uma chave liga/desliga e um limite por conta.
3. Quem quer entrar numa equipe tem três caminhos: aceitar ou recusar um **convite** recebido, **buscar** equipes pelo nome e **pedir para entrar**.
4. Um admin aprova ou recusa pedidos e escolhe o papel de quem entra.
5. A pessoa pode **sair da equipe** e, sem equipe, entrar em outra ou criar a sua.
6. Uma equipe nunca enxerga outra, nem dados, nem nomes, a menos que ela escolha aparecer na busca.

## Não objetivos

- Várias equipes por pessoa (uma só, como hoje) e troca de equipe no app.
- E-mail e notificações (o admin vê os pedidos numa lista no app).
- Transferir a administração com um fluxo próprio (quem quer sair sendo o último admin promove outro membro antes, com a tela de Membros que já existe).
- Cobrança, planos e domínio próprio por equipe.

## Anti-objetivos (seria falha mesmo funcionando)

- Dados de uma equipe acessíveis por outra, ou por quem não faz parte dela.
- Uma pessoa entrar numa equipe sem ter aceitado ou sem um admin ter aprovado.
- A busca expor equipes que escolheram não aparecer.
- Abrir a criação de equipes em produção sem a proteção contra abuso.
- Uma conta sem e-mail verificado pelo Google criar equipe, buscar, pedir entrada ou aceitar convite. Vale a regra da fase 1 (item 3): **toda rota nova exige e-mail verificado** (`identity.verifiedEmail`). Quem não o tem recebe o estado `email_unverified` e vê só a tela de "e-mail não verificado", sem nenhuma das opções.

## Decisões do usuário (2026-12-15)

| Tema | Decisão |
|---|---|
| Entrar | Convites mais busca por nome, com pedido de entrada |
| Equipes por pessoa | Uma só |
| Aprovação | Qualquer admin aprova e escolhe o papel (`admin` ou `member`) |
| Visibilidade | A equipe vem **oculta** da busca por padrão; um admin libera |
| Aviso ao admin | Lista na tela de membros, com contador no menu; sem e-mail |
| Pedido | Dá para cancelar e pedir de novo na hora; um só pedido pendente por pessoa |
| Abuso | Chave liga/desliga (desligada por padrão) e limite de equipes criadas por conta: **3** |
| Sair da equipe | Entra na 01c: qualquer membro sai; o último admin não sai sem antes promover outro |
| Divisão | Três histórias, cada uma com PR próprio |

## Auditoria de isolamento (história 01a)

Varredura de todas as consultas da API em 2026-12-15, mais o que o plano pediu: tokens de ingestão, conexões, sincronizadores e unicidade de endereços.

**Hoje nenhuma consulta alcança dados de outra equipe.** Toda consulta filtra por `teamId`, ou por um `projectId` já conferido por `ProjectsService.findOwned`. A ingestão, as conexões e os sincronizadores foram conferidos um a um. O banco, porém, não impõe nada disso: o RLS não tem política (o Prisma conecta como dono da tabela) e não há chave estrangeira composta. Só o código separa as equipes.

O que **quebra ao abrir** (a suposição de uma equipe só) e onde a spec manda corrigir:

| # | Risco | Onde | Quando corrigir |
|---|---|---|---|
| 1 | Com mais de um vínculo por pessoa, o `TeamGuard` e o `GET /me` escolheriam uma equipe ao acaso (`findFirst` sem `orderBy`). | `team.guard.ts:28`, `me.service.ts:34,56,130`, `team.service.ts` | Não se aplica: a **unicidade `memberships.user_id` fica**. A spec proíbe removê-la sem antes haver escolha explícita de equipe (fora desta fase). |
| 2 | **Aceite de convite sem consentimento e sem escopo de equipe.** Qualquer admin de qualquer equipe convida qualquer e-mail, e no primeiro `GET /me` o convite pendente mais antigo vira vínculo. Um desconhecido pode puxar alguém para a sua equipe, inclusive como admin. Remover alguém de uma equipe não cancela os convites de outras. | `me.service.ts:117-148` | **01c:** o convite deixa de ser aceito sozinho; a pessoa aceita ou recusa numa lista. Até lá, a chave de criação aberta **não pode ser ligada em produção**. |
| 3 | O `slug` da equipe é único no mundo, e a criação com slug repetido estoura 500 (`team.int-spec.ts` afirma isso). Com desconhecidos, o endereço é disputado. | `schema.prisma:108`, `team.service.ts` | **01b:** conflito vira 409 com mensagem no campo. |
| 4 | O índice `teams_singleton_key` e `OWNER_EMAIL` só admitem a primeira equipe. | migração `20261127164447`, `team.service.ts`, `me.service.ts:45` | **01b** |
| 5 | A busca e o pedido expõem a existência de equipes a qualquer conta logada. | nova | **01c:** só equipes liberadas, com limite de buscas. |

Riscos menores, sem vazamento hoje:

- Os sincronizadores varrem todas as equipes em fila única (10 itens por rodada, prazo de até 90 s cada): uma plataforma lenta atrasa as demais. Registrado em `pendencias.md`.
- O limite de requisições é por IP para a API toda: pipelines de equipes diferentes no mesmo runner dividem o balde. Registrado em `pendencias.md`.
- Uma só chave cifra as credenciais de todas as equipes; vazar a chave expõe todas.
- Sem chave estrangeira composta, o banco aceita ligações cruzadas (conexão de outra equipe num projeto, `ingest_tokens.team_id` diferente do projeto). Só o código defende; cada defesa agora tem teste.

### Testes de isolamento acrescentados na 01a

- Ingestão: duas equipes com o mesmo nome de ambiente e de serviço; cada token avisa só o seu projeto (`pipeline-notice.int-spec.ts`).
- Ingestão: token cuja equipe não é a dona do projeto recebe 401 e nada é gravado.
- Conexão de código de outra equipe, com credencial válida, ligada ao projeto por engano: 404 e a plataforma nem é chamada (`project-repositories.int-spec.ts`). Conferido por mutação: sem o filtro por equipe, o teste falha.

### Lacunas de teste que a 01b fecha antes de ligar a abertura

1. `merge-release.int-spec.ts`: configurar as duas equipes iguais e ver cada uma usar só a própria conexão e o próprio PR (hoje o projeto da Vega nunca é selecionado).
2. `ticket-sync.int-spec.ts`: a conexão da Vega é inválida, então o teste não mostraria uma resposta da Acme chegando à Vega com a mesma chave de ticket.
3. `deploy-reader`: uma rodada do agendador (`readDue`) com as duas equipes configuradas e o mesmo repositório e commit.
4. Conexão de código de outra equipe em `listRepositories`, importação, `deploy-reader` e `merge-release` (hoje só o caminho de `listRepositories`).
5. Colisão de slug de equipe e criação de uma segunda equipe pelo `POST /team`.

## Modelo de dados

- `Team`: sai o `singleton` e o índice parcial. Entram `discoverable` (boolean, **falso** por padrão, inclusive para a equipe que já existe) e `createdById` (opcional, para o limite por conta).
- `Membership`: continua com `userId` único. Uma equipe por pessoa.
- `Invite`: ganha o estado `declined` (recusado pela pessoa). O convite deixa de virar vínculo no `GET /me`.
- `JoinRequest` (nova): `id`, `teamId`, `userId`, `status` (`pending`, `approved`, `rejected`, `canceled`), `decidedById`, `role` (papel dado na aprovação), datas. Índice único parcial: um pedido `pending` por pessoa. RLS ligado, sem políticas.
- `GET /me` passa a devolver `no_team` (e-mail verificado, sem equipe; traz `email`, `canCreateTeam` e, desde a 01c, `inviteCount` (quantos convites esperam) e `joinRequest` (o pedido pendente da pessoa, ou `null`); a lista de convites vem de `GET /me/invites`). `member.team` traz `discoverable` no lugar de `needs_team` e `not_invited`, e `email_unverified` (o Google não confirmou o e-mail) à parte. Decidido no planejamento da 01b: um estado só para as duas situações misturaria quem pode escolher com quem não pode nada.

## API (esboço)

| Rota | Quem | O que faz |
|---|---|---|
| `POST /team` | qualquer pessoa sem equipe | Cria a equipe e o primeiro projeto. 403 se a chave estiver desligada (exceto `OWNER_EMAIL`), 429 se passou do limite. |
| `GET /me/invites`, `POST /me/invites/:id/accept`, `.../decline` | pessoa sem equipe | Lista, aceita ou recusa os convites do próprio e-mail verificado. |
| `GET /teams/search?q=` | pessoa sem equipe | Busca por nome entre equipes liberadas. Mínimo de 3 letras, resultado limitado, limite de requisições. Devolve só nome e endereço. |
| `POST /join-requests`, `DELETE /join-requests/:id` | pessoa sem equipe | Pede para entrar e cancela o pedido. |
| `GET /join-requests`, `POST /join-requests/:id/approve` (com o papel), `.../reject` | admin | Lista e decide os pedidos da própria equipe. |
| `PATCH /team` (`discoverable`) | admin | Libera ou oculta a equipe na busca. |
| `POST /team/leave` | membro | Sai da equipe (a pessoa volta ao estado "sem equipe"). Recusa se for o último admin e houver outros membros. Reaproveita o que a remoção por admin já faz com as reservas e bloqueios da pessoa. |

Toda gravação que muda o vínculo trava a equipe (`lockTeam`), como já fazem convites e remoções, e o banco garante a unicidade: um vínculo por pessoa e um pedido pendente por pessoa.

Regras do fluxo (a 01c as cumpre e testa, inclusive com requisições simultâneas):

- **A pessoa existe antes de ter equipe.** Hoje o `User` só nasce junto com o vínculo. Para um pedido ou um convite aceito, a linha de `User` é criada (`saveUser`) no primeiro passo; o admin vê nome, e-mail e avatar de quem pediu.
- **Um vínculo só, de qualquer caminho.** Aceitar um convite cancela os pedidos pendentes da pessoa, e criar uma equipe também. Se um admin aprovar um pedido de quem já tem vínculo (corrida), a violação de unicidade vira 409 com mensagem clara, e o pedido fica `canceled`.
- **O convite mostra quem convidou.** Os nomes de equipe não são únicos (só o endereço), e qualquer admin convida qualquer e-mail. A lista de convites mostra nome da equipe, endereço, nome e e-mail de quem convidou e o papel oferecido, para a pessoa reconhecer o remetente.
- **Pedidos não se acumulam.** Cada pessoa tem no máximo 1 pedido pendente no total e a lista do admin mostra só os pendentes. Os `canceled` e `rejected` de mais de 30 dias são apagados, e pedir de novo à mesma equipe mais de 5 vezes em 24 horas é recusado (429).

## Abuso

- Variável `OPEN_TEAMS` (booleana, desligada por padrão). Com ela desligada, nada muda em relação a hoje: só o `OWNER_EMAIL` cria a primeira equipe.
- Variável `TEAM_CREATION_LIMIT` (padrão **3**, decidido em 2026-12-15): quantas equipes uma conta pode ter criado ao todo, contadas por `createdById`, mesmo que depois saia delas. Com "Sair da equipe" (01c), o limite passa a valer de fato: sem ele, criar, sair e criar de novo seria um laço sem fim.
- A busca e os pedidos têm limite de requisições **por conta**. É um mecanismo novo: o `rate-limit.guard.ts` de hoje conta por IP, em memória, para a API toda. A 01c cria um limite por conta (e por equipe, para os pedidos) e diz o que acontece com mais de uma instância da API: contagem em memória não se soma, então o limite vale por instância, ou passa a ser guardado no banco. Sem ele, a busca por nome permite varrer os nomes das equipes liberadas.
- **Ordem de ligar em produção:** 01b e 01c entregues e conferidas, auditoria acima fechada, Google fora do modo de teste (pendência do usuário, abaixo).
- **Trava no código, não só no texto:** enquanto o aceite de convite por consentimento não existia, a API **recusava iniciar** com `OPEN_TEAMS` ligada e `NODE_ENV=production` (validação em `config/env.ts`). A 01c retirou a trava no mesmo PR que trocou o aceite; o que falta para ligar em produção é só o Google fora do modo de teste (guia de operação).

## Telas

- Substitui "Crie a equipe" e "Você não tem acesso a esta equipe" por uma tela de escolha. Convites, busca e pedido ficam num fluxo "Entrar em equipe"; a criação, num formulário "Criar equipe" (nome, endereço, primeiro projeto).
- O admin vê os pedidos pendentes na tela de Membros, e o item "Equipe" do menu mostra um contador.
- A opção de aparecer na busca e o botão "Sair da equipe" ficam na página "Visão geral" da equipe (o botão com confirmação).
- Só componentes e tokens existentes; as telas entram em `docs/design/screens/` antes do código.

## Decisões da segunda rodada e pendências do usuário

Decididas em 2026-12-15:

1. **Sair da equipe: incluir.** Entra na 01c (`POST /team/leave`). Regras propostas: qualquer membro sai; o último admin com outros membros na equipe precisa promover outro antes; quem é o único membro pode sair e a equipe fica sem ninguém (oculta da busca, convites e pedidos pendentes cancelados). A 01c confirma o desenho.
2. **Limite de equipes criadas por conta: 3.** A equipe que já existe fica com `createdById` nulo e não conta. Se a conta for apagada, `createdById` fica nulo e a equipe continua.

**Pendente do usuário (indeciso por enquanto):**

3. **Google em produção.** Conferir se a tela de consentimento aceita qualquer conta e não só os usuários de teste ([Google OAuth](../../operacao/google-oauth.md)). É passo do usuário. **Não bloqueia a 01b nem a 01c** (os dois se desenvolvem e testam com o Supabase local); só impede ligar `OPEN_TEAMS` em produção.

## Para planejar a 01b

A 01b se planeja em outra sessão. O que já está decidido e o que sobra:

- **Decidido:** tela de escolha (criar equipe funciona; "Entrar em equipe" mostra um aviso até a 01c), `GET /me` com os estados `no_team` (e-mail verificado) e `email_unverified` (à parte), migração (sai `singleton`, entram `discoverable` e `createdById`), `POST /team` aberto com `OPEN_TEAMS` (trava em produção até a 01c) e `TEAM_CREATION_LIMIT` = 3, conflito de slug vira 409, e-mail verificado em toda rota nova.
- **Antes de entregar:** fechar as cinco lacunas de teste de isolamento ("Lacunas de teste que a 01b fecha").
- **A decidir no planejamento (técnico):** onde mora a contagem do limite (consulta por `createdById` dentro da transação travada); (resolvido na 01b: `/onboarding` é a escolha, `/onboarding/equipe` o formulário, `/sem-permissao` só o e-mail não verificado); nome e texto das telas.
- **Ler antes:** esta spec, o [ADR 0013](../../adr/0013-equipes-abertas.md), `docs/backlog/pendencias.md`, `docs/design/` e as telas atuais em `docs/design/screens/` (a nova tela de escolha nasce lá antes do código). Código: `apps/api/src/me/me.service.ts`, `apps/api/src/team/team.service.ts`, `apps/api/prisma/schema.prisma`, `packages/shared/src/auth.ts`, `apps/web/src/app/RequireMember.tsx`.
- **Branch e PR:** `feat/f4-01b-criar-equipe-aberta` e `feat(fase 4): …`.

## Fora do escopo desta spec

Perfil público de equipe, link de convite, aprovação automática por domínio de e-mail, e-mail de aviso.
