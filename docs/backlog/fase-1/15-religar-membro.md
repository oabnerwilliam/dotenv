# 15 — Religar membro pelo e-mail

**Estado:** concluída · **Depende de:** 14 · **Spec:** §5, passo 3 · **Origem:** limite conhecido do PR #11

Como membro, quero continuar entrando se a minha conta for recriada no Supabase.

## Problema
A spec manda aceitar o e-mail verificado de um membro ou de um convite pendente. O `GET /me` acha o membro só pelo id da conta (`supabaseId`) e usa o e-mail só para convites. Com a conta recriada, o id muda e o membro cai em "sem permissão". Se for o único admin, só se resolve no banco.

## Critérios de aceite
- [x] Quem entra com o e-mail verificado de um membro, por uma conta nova, entra como esse membro, com o mesmo papel, e os acessos seguintes funcionam.
- [x] E-mail não verificado ou apenas presente no token não religa nada.
- [x] Se a conta antiga ainda existir no Supabase, nada é religado.
- [x] Membro removido não é religado.
- [x] Duas requisições simultâneas respondem `member` e mantêm um só vínculo.
- [x] A decisão e o risco de e-mail reaproveitado ficam registrados em ADR.
- [x] O `README.md` descreve o que existe hoje: as telas de membros e convites existem; ambientes, board e histórico ainda não (pendência da homologação da 14).

## Fora de escopo
Atualizar o e-mail de quem o trocou no Google; recuperação por outro meio.

## Decisões (2026-11-28)
- **Só religar se a conta antiga não existir mais.** A API consulta o id antigo no Supabase e só troca se a resposta for "usuário não encontrado". Cobre a conta recriada e impede que uma segunda conta, com o mesmo e-mail, tome o lugar de uma conta ainda ativa. É mais rígido que o texto da spec e custa uma consulta a mais.
- **Entra junto a pendência do README** (origem "História 14 (homologação)"). As outras pendências continuam em `pendencias.md`.
- **Troca de e-mail no Google não é tratada aqui.** Continua em "Fora de escopo" e voltou para as pendências abertas. Resolvida na [história 16](16-troca-de-email.md): a remoção cancela também o convite do e-mail novo.
- **Convite pendente do mesmo e-mail fica "aceito" ao religar** (decidido pelo orquestrador na sessão autônoma). Mantém o comportamento atual: some de "Convites pendentes" e o papel do membro não muda. Pelo app esse convite não chega a existir (não se convida quem já é membro). Se a conta antiga ainda existir, o convite não é tocado; convite de outra equipe continua pendente.

## Plano de implementação

Conferido contra a `main` (`ca92816`). API e documentação; sem migração, sem tela e sem etapa de front.

### O que o código atual faz
- `MeService.getMe`: vínculo pelo id → e-mail verificado (`IdentityVerifier.verifiedEmail`) → `acceptInvite` → vínculo pelo id → dono sem equipe → `not_invited`.
- `acceptInvite` já troca a conta de um membro quando há convite pendente do mesmo e-mail (o `saveUser` grava o id novo), **sem conferir se a conta antiga existe**. Isso contraria o terceiro critério: a religação passa a ter um caminho só.
- `lockTeam` (história 14) responde 409 `CONFLICT` se a trava demorar; a religação herda esse comportamento sem código novo.

### Contratos
Sem mudança em `packages/shared`, rotas ou schemas. `GET /me` continua devolvendo `Me`.

| Situação | Resposta | Gravação |
|---|---|---|
| Religou | 200 `member` | id da conta, nome e avatar; convite (decisão acima) |
| Conta antiga existe | 200 `not_invited` | nada |
| Falha ao consultar o Supabase | 500 `INTERNAL` | nada |
| Trava da equipe fora do prazo | 409 `CONFLICT` | nada |

### Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `apps/api/src/auth/identity-verifier.ts` | novo `accountExists(supabaseId): Promise<boolean>` |
| `apps/api/src/auth/__tests__/identity-verifier.spec.ts` | regras do `accountExists` com o Supabase simulado |
| `apps/api/test/identity.int-spec.ts` (novo) | confere as respostas do Supabase Auth local |
| `apps/api/src/me/me.service.ts` | religar o membro; `acceptInvite` deixa de mexer em quem tem vínculo |
| `apps/api/test/support/auth.ts` | o stub ganha `deleted: Set<string>` e `accountExists` |
| `apps/api/test/me.int-spec.ts`, `apps/api/test/members.int-spec.ts` | religação e disputas |
| `docs/adr/0004-religar-membro-pelo-email.md` (novo) | decisão e riscos |
| `README.md` | estado atual do app e avisos |

`save-user.ts` não muda: já grava o id novo na linha do e-mail e desliga uma linha solta que use a mesma conta (ADR 0003).

### Tarefa 1 — Saber se a conta ainda existe [back]
`accountExists` usa `auth.admin.getUserById`: usuário devolvido → `true`; erro com `code === 'user_not_found'` → `false`; qualquer outro erro → lança, sem a mensagem original. O tratamento de erro é o mesmo do `verifiedEmail`: extrair para um método privado, sem duplicar.

Conta excluída no modo "soft delete" ainda é devolvida pelo Supabase Auth (com `deleted_at`), então conta como existente. É o que a decisão aprovada diz; o painel e o `deleteUser` excluem de vez por padrão.

- [x] `identity-verifier.spec` `accountExists devolve true quando o Supabase devolve o usuário` (inclusive um com `deleted_at`).
- [x] `identity-verifier.spec` `accountExists devolve false só para user_not_found`.
- [x] `identity-verifier.spec` `accountExists falha com erro interno quando o Supabase está ...`: mesma tabela de falhas do `verifiedEmail`; sem `code` e sem e-mail na mensagem.
- [x] `identity.int-spec` `accountExists acompanha a conta no Supabase local`: `IdentityVerifier` com cliente real (`supabaseStatus()`); conta `<uuid>@acme.example` criada → `true`; excluída → `false`. Excluir a conta também se o teste falhar. Prova que o código de erro simulado é o real.
- [x] Commit `feat(api): consultar se a conta ainda existe no Supabase`.

### Tarefa 2 — Religar no `GET /me` [back]
**Ordem no `getMe`:** vínculo pelo id → e-mail verificado → há vínculo de alguém com esse e-mail? **religar** : aceitar convite → vínculo pelo id → dono sem equipe → `not_invited`.

**Religar:**
1. Achar o vínculo pelo e-mail, com `teamId` e o `supabaseId` antigo. Sem filtro de equipe de propósito, como no convite (comentar).
2. `accountExists(idAntigo)` fora da transação, para não segurar a trava esperando a rede. Se existir, parar.
3. Transação: `lockTeam` como primeira instrução; conferir que o vínculo dessa equipe **ainda é desse e-mail e ainda tem o mesmo id antigo** (outra requisição pode ter removido a pessoa ou religado outra conta); `saveUser`; marcar `accepted` o convite pendente desse e-mail nessa equipe. O papel não muda.

**`acceptInvite`:** dentro da trava, se existir vínculo pelo e-mail ou pela conta, sair sem gravar nada. Saem o ramo de outra equipe e o de "conta recriada", com os comentários.

**Stub:** por padrão a conta existe; o teste declara as excluídas em `identity.deleted`. Limpar o conjunto no `reset()` e as chamadas do mock no `beforeEach`.

`me.int-spec`, `describe('conta recriada')` (vermelho primeiro; os de recusa sem convite já nascem verdes e ficam como proteção):
- [x] `entra como o mesmo membro, com o mesmo papel` (`it.each`: membro, único admin e dono com `OWNER_EMAIL`): `member`, mesmo `user.id`, papel e equipe; `supabaseId` novo; um só vínculo.
- [x] `os acessos seguintes funcionam`: segundo `GET /me` igual, sem nova chamada a `accountExists`; `GET /members` com o token novo → 200.
- [x] `sem e-mail verificado não religa`: e-mail do membro só no token → `not_invited`; linhas iguais; `accountExists` não é chamado.
- [x] `com a conta antiga existente não religa`: `not_invited`; linhas iguais.
- [x] `com a conta antiga existente, o convite pendente não religa`: `not_invited`; `supabaseId` igual; convite `pending`.
- [x] `falha ao consultar a conta antiga responde 500 e nada é gravado`.
- [x] `membro removido não é religado`: sem vínculo → `not_invited`; `supabaseId` igual.
- [x] `quem é removido durante a consulta da conta antiga não é religado` (acrescentado na implementação: prova a reconferência dentro da trava).
- [x] `o convite pendente do mesmo e-mail fica aceito e o papel não muda` (substitui `quem já tem vínculo não ganha um segundo nem muda de papel`).
- [x] Ajustar `convite de outra equipe para quem já tem vínculo não troca a equipe`: declarar a conta antiga excluída; equipe mantida e convite `pending`.
- [x] `duas chamadas simultâneas religam uma vez`: com `raceUnderTeamLock`; as duas `member`; um só vínculo.
- [x] `duas contas novas com o mesmo e-mail: só uma é religada`: com `raceUnderTeamLock`; uma `member` e uma `not_invited`; o `supabaseId` é o da vencedora.

`members.int-spec`, em `concorrência`:
- [x] `remoção e religação simultâneas não deixam o vínculo`: com `raceUnderTeamLock`; remoção 200, `/me` 200 em qualquer ordem; nenhum vínculo ao final.
- [x] Commit `fix(api): religar membro pelo e-mail verificado`.

### Tarefa 3 — ADR e README [back]
**ADR 0004** registra: religar só com a conta antiga inexistente e e-mail verificado; alternativas (religar sempre que o e-mail bater; só por novo convite); riscos e limites:
- quem passar a controlar um e-mail reaproveitado, depois de excluída a conta antiga, entra como aquele membro, inclusive admin; a defesa é remover quem saiu da equipe;
- conta excluída por "soft delete" não é religada;
- API apontada para outro projeto do Supabase passa a ver todas as contas antigas como inexistentes;
- quem trocou o e-mail no Google e teve a conta recriada não é religado.

**README:**
- [x] Parágrafo **Estado** passa a: "em desenvolvimento. Já dá para entrar com Google, criar a equipe com o primeiro projeto, criar, renomear e arquivar projetos e gerenciar membros e convites (convidar, cancelar convite, mudar o papel e remover). Quem não é membro nem convidado fica de fora. Os ambientes ainda não existem: o board e o histórico de cada projeto são telas provisórias, e as Configurações só tratam do próprio projeto."
- [x] Na linha do `pnpm codegen`, citar quem o chama: `dev`, `typecheck`, `test`, `test:e2e` e `build` (o `lint` não chama).
- [x] Em "Avisos": o `pnpm test` cria e exclui uma conta `@acme.example` no login do Supabase local.
- [x] Commits `docs(adr): religar membro pelo e-mail` e `docs: atualizar o estado do app no README`.

### Revisor
Foco em segurança: de onde vem o e-mail; nenhum outro caminho troca a conta de um membro; reconferência dentro da trava; disputa com remoção; isolamento entre equipes; nada de e-mail ou id em log.
