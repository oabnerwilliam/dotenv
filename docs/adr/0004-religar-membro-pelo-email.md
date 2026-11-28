# ADR 0004 — Membro com a conta recriada é religado pelo e-mail verificado

**Estado:** aceita (história 15) · **Data:** 2026-11-28

## Contexto
A API reconhece o membro pelo `supabaseId` (o `sub` do token). Se a conta dele for excluída no Supabase e criada de novo, o id muda e ele cai em "sem permissão". Sendo o único admin, só se resolvia no banco. A spec (§5, passo 3) manda aceitar o e-mail verificado de um membro.

## Decisão
- O `GET /me` religa quem não é membro pela conta, mas tem o **e-mail verificado** de um membro (ADR 0002). O e-mail do token não vale.
- Só religa se a **conta antiga não existir mais**: a API consulta o id antigo no Supabase Auth e só segue quando a resposta é `user_not_found`. Conta existente: nada muda. Outra falha: erro interno, e nada é gravado.
- A consulta acontece fora da transação. Dentro dela, com a equipe travada, o vínculo é conferido de novo: ainda do mesmo e-mail e da mesma conta antiga.
- Mudam a conta, o nome e o avatar. Equipe, vínculo e papel continuam. Um convite pendente do mesmo e-mail nessa equipe fica `accepted`.
- Cada religação gravada deixa um aviso de texto fixo no log, sem e-mail nem id.
- A religação é o único caminho do `GET /me` que troca a conta de um membro: o aceite de convite não altera quem já tem vínculo.

É mais rígido que o texto da spec e custa uma consulta a mais no Supabase, só para quem não foi reconhecido pela conta.

## Alternativas
- **Religar sempre que o e-mail verificado bater:** mais simples, mas uma segunda conta com o mesmo e-mail tomaria o lugar de uma conta ainda ativa.
- **Religar só por um novo convite:** não se convida quem já é membro; outro admin teria de remover e convidar de novo, e o único admin continuaria sem saída.

## Riscos e limites
- Quem passar a controlar um e-mail reaproveitado, depois de excluída a conta antiga, entra como aquele membro, inclusive admin. A defesa é remover da equipe quem saiu.
- Conta excluída por "soft delete" ainda é devolvida pelo Supabase Auth e não é religada. O painel e o `deleteUser` excluem de vez por padrão.
- A API apontada para outro projeto do Supabase passa a ver todas as contas antigas como inexistentes: cada membro é religado no próximo acesso com o e-mail dele.
- Quem trocou o e-mail no Google e teve a conta recriada não é religado: o e-mail novo não é o de nenhum membro.
