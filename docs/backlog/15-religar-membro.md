# 15 — Religar membro pelo e-mail

**Estado:** a fazer · **Depende de:** 14 · **Spec:** §5, passo 3 · **Origem:** limite conhecido do PR #11

Como membro, quero continuar entrando se a minha conta for recriada no Supabase.

## Problema
A spec manda aceitar o e-mail verificado de um membro ou de um convite pendente. O `GET /me` acha o membro só pelo id da conta (`supabaseId`) e usa o e-mail só para convites. Com a conta recriada, o id muda e o membro cai em "sem permissão". Se for o único admin, só se resolve no banco.

## Critérios de aceite
- [ ] Quem entra com o e-mail verificado de um membro, por uma conta nova, entra como esse membro, com o mesmo papel, e os acessos seguintes funcionam.
- [ ] E-mail não verificado ou apenas presente no token não religa nada.
- [ ] Se a conta antiga ainda existir no Supabase, nada é religado.
- [ ] Membro removido não é religado.
- [ ] Duas requisições simultâneas respondem `member` e mantêm um só vínculo.
- [ ] A decisão e o risco de e-mail reaproveitado ficam registrados em ADR.

## Fora de escopo
Atualizar o e-mail de quem o trocou no Google; recuperação por outro meio.

## Decisão (aprovada em 2026-11-28)
**Só religar se a conta antiga não existir mais.** A API consulta o id antigo no Supabase e só troca se a resposta for "usuário não encontrado". Cobre a conta recriada e impede que uma segunda conta, com o mesmo e-mail, tome o lugar de uma conta ainda ativa. É mais rígido que o texto da spec e custa uma consulta a mais.

## Decisão em aberto (perguntar antes de implementar)
Vindo das pendências (PR #11): quem troca o e-mail no Google continua com o antigo na lista de membros. Se houver convite pendente para o novo e a pessoa for removida, ela volta no próximo acesso. Hoje "Fora de escopo" exclui atualizar o e-mail; decidir se continua assim ou se a história passa a tratar o caso.

## Plano de implementação

Escrito contra a `main` (`036a636`). Só API; sem migração e sem tela.

### Tarefa 1 — Religar no `GET /me` [back]
**Arquivos:** `apps/api/src/me/me.service.ts`, `apps/api/src/auth/identity-verifier.ts`, `apps/api/test/me.int-spec.ts`, `docs/adr/0004-religar-membro-pelo-email.md`

**Ordem no `getMe`:** vínculo pelo id → e-mail verificado → **vínculo pelo e-mail** → convite → dono sem equipe → `not_invited`.

A troca acontece numa transação: `lockTeam` como primeira instrução, conferir de novo que o vínculo existe e então `saveUser`, que já grava o id novo na linha do e-mail e desliga uma linha solta que use a mesma conta.
- [ ] int-spec (vermelho primeiro): conta nova com e-mail de membro → `member`, mesmo `user.id` e papel; chamada seguinte e rota protegida funcionam; vale para o único admin e para o dono; sem e-mail verificado → `not_invited` e nada muda; removido → `not_invited`; remoção disputando com a religação não recria o vínculo; duas chamadas simultâneas → um vínculo.
- [ ] Conta antiga ainda existente → `not_invited`; falha na consulta → 500, nada gravado. A consulta ao Supabase fica fora da transação, para não segurar a trava esperando a rede.
- [ ] Revisar o teste "quem já tem vínculo não ganha um segundo nem muda de papel", que passa a ser atendido antes do convite: decidir o destino do convite pendente do mesmo e-mail.
- [ ] ADR 0004.
- [ ] Commit `fix(api): religar membro pelo e-mail verificado`.

### Revisor
Foco em segurança: de onde vem o e-mail, disputa com remoção e isolamento entre equipes.
