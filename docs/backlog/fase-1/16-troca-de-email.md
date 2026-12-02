# 16 — Troca de e-mail no Google

**Estado:** a fazer · **Depende de:** 15 · **Spec:** §5 · **Origem:** limite conhecido do PR #11 (revisão das pendências de 2026-11-28)

Como admin, quero que uma pessoa removida continue fora da equipe, mesmo que tenha trocado o e-mail no Google.

## Problema
Quem troca o e-mail no Google continua com o antigo na lista de membros. A remoção (`MembersService.remove`) cancela só os convites pendentes do e-mail guardado. Se houver convite pendente para o e-mail novo e a pessoa for removida, o `GET /me` aceita esse convite no próximo acesso e ela volta.

Contorno até lá: cancelar o convite pendente do e-mail novo antes de remover a pessoa.

## Critérios de aceite
- [ ] Pessoa removida não volta à equipe por um convite pendente criado antes da remoção para o e-mail novo da mesma conta.

## Fora de escopo
Recuperação de conta por outro meio.

## Decisões em aberto (resolver no planejamento, antes de implementar)
- Como a API descobre o e-mail novo: consultar o Supabase na hora de remover, ou atualizar o e-mail guardado quando a pessoa acessa.
- O que a lista de membros mostra depois da troca (a história 15 deixou essa atualização fora do escopo).
- O que fazer se o Supabase não responder durante a remoção.

## Plano de implementação
A escrever pelo `planejador`, depois das decisões acima.
