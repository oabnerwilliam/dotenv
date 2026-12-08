# 16 — Troca de e-mail no Google

**Estado:** concluída · **Depende de:** 15 · **Spec:** §5 · **Origem:** limite conhecido do PR #11 (revisão das pendências de 2026-11-28)

Como admin, quero que uma pessoa removida continue fora da equipe, mesmo que tenha trocado o e-mail no Google.

## Problema
Quem troca o e-mail no Google continua com o antigo na lista de membros. A remoção (`MembersService.remove`) cancela só os convites pendentes do e-mail guardado. Se houver convite pendente para o e-mail novo e a pessoa for removida, o `GET /me` aceita esse convite no próximo acesso e ela volta.

Contorno até lá: cancelar o convite pendente do e-mail novo antes de remover a pessoa.

## Critérios de aceite
- [x] Pessoa removida não volta à equipe por um convite pendente criado antes da remoção para o e-mail novo da mesma conta.

## Fora de escopo
Recuperação de conta por outro meio.

## Decisões (2026-12-08)
- **E-mail novo:** a API consulta o Supabase na hora de remover (`IdentityVerifier.verifiedEmail`) e cancela os convites pendentes da equipe para os dois e-mails: o guardado e o atual. Não atualiza o e-mail guardado a cada acesso.
- **Lista de membros:** continua mostrando o e-mail guardado; atualizá-lo segue fora do escopo.
- **Supabase fora do ar na remoção:** a remoção é recusada (erro 500 "Tente novamente", registrado no log) e nada é gravado. Assim o furo nunca fica aberto sem o admin saber.

## Plano de implementação
- [x] Testes de integração em `apps/api/test/members.int-spec.ts`: o convite do e-mail novo é cancelado (e o de outro e-mail, não); com o Supabase falhando, a remoção responde 500 e o vínculo e o convite ficam como estavam.
- [x] `MembersService.remove` consulta o e-mail atual antes da transação (a equipe não fica travada esperando a rede) e cancela os convites dos dois e-mails dentro dela.
- [x] `MembersModule` importa `AuthModule` para injetar o `IdentityVerifier`.

## Limites conhecidos
- Se a pessoa trocar o e-mail depois da consulta e antes da transação, o convite do e-mail mais novo não é cancelado (janela de milissegundos; o admin pode remover de novo).
- Convite para o e-mail novo criado depois da remoção é um convite novo e vale: é uma decisão do admin.
