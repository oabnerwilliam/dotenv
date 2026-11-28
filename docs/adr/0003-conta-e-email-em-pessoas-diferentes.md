# ADR 0003 — Quando a conta e o e-mail apontam para pessoas diferentes, vale o e-mail

**Estado:** proposta (história 04) · **Data:** 2026-11-28

## Contexto
`User` tem dois campos únicos: `email` (verificado pelo Google) e `supabaseId` (o `sub` do token). No aceite de um convite, ou na criação da equipe, o e-mail pode estar numa linha e a conta em outra: por exemplo, alguém removido que volta com um e-mail que já pertence a um registro antigo. Gravar a conta na linha do e-mail viola o único de `supabase_id`, e o `GET /me` passa a responder 500 sempre.

## Decisão
- A linha do **e-mail verificado** é a pessoa: é por ele que o convite é feito e o acesso decidido (ADR 0002).
- A outra linha, que não pode ter vínculo, é desligada da conta recebendo um `supabaseId` aleatório, na mesma transação. Ela não é apagada nem muda de e-mail.

## Alternativas
- **Valer a conta e mover o e-mail:** exigiria inventar um e-mail para a linha antiga, justamente o dado que aparece na tela.
- **Juntar as duas linhas:** apaga um registro que o histórico poderá referenciar.
- **`supabaseId` opcional, com `null` na linha antiga:** diz melhor o que aconteceu, mas pede migração e trata como opcional um campo que só falta neste caso raro.
- **Recusar com erro claro:** a pessoa ficaria sem entrar até alguém mexer no banco.

## Consequências
- Um `supabaseId` no banco pode não existir no Supabase Auth.
- Se a linha desligada voltar a ser usada (outra conta com o e-mail dela), é religada pelo e-mail.
- Quem controla um e-mail verificado assume o registro daquele e-mail, como já acontecia na 03.
