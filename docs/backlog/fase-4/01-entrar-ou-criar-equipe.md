# 01 — Entrar em uma equipe ou criar a sua

**Estado:** dividida em três (em 2026-12-15): [01a](01a-isolamento-e-spec.md) concluída; [01b](01b-criar-equipe-aberta.md) e [01c](01c-entrar-em-equipe.md) a planejar · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) (aprovada; muda a fase 1, "Autenticação e acesso" itens 3 a 5, e o fora de escopo "cadastro aberto de empresas") · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nova · **Decidida em:** 2026-12-14, pedido do usuário

Esta página guarda a história original e as perguntas que ela levantou; as decisões de 2026-12-15 e o trabalho de cada parte estão na spec e nas três histórias.

Como pessoa que acabou de entrar com o Google e não tem equipe, quero escolher entre entrar em uma equipe e criar a minha, para usar o app sem depender de ser o dono dele ou de já ter sido convidada.

## Direção

Decidido pelo usuário em 2026-12-14:

- **Qualquer e-mail** que entrar sem equipe cai numa tela com duas opções: "entrar em equipe" ou "criar equipe".
- **Entrar em equipe** leva a uma lista de convites ou a uma busca de equipe com pedido de entrada. A forma (uma, outra ou as duas) está em aberto.
- É uma história grande: pode virar mais de uma no planejamento.

## Como é hoje

É o comportamento desenhado na fase 1, de uma equipe só e fechado por convite:

- `GET /me` (`apps/api/src/me/me.service.ts`): membro entra; convite pendente para o e-mail verificado vira vínculo sozinho; o `OWNER_EMAIL` sem equipe criada recebe `needs_team`; o resto recebe `not_invited`.
- `POST /team` (`apps/api/src/team/team.service.ts`): 403 para quem não é o `OWNER_EMAIL`.
- Banco: índice único parcial em `teams.singleton` (migração `20261127164447_auth_equipe`), que só admite uma equipe principal.

## A ver no planejamento

- **Uma equipe por pessoa** continua? Manter deixa a história bem menor. "Várias equipes por pessoa" está fora de escopo hoje.
- **Convites:** continuam aceitos sozinhos no primeiro acesso, ou a pessoa passa a aceitar ou recusar numa lista?
- **Busca de equipe:** mostra nomes de equipes a qualquer pessoa logada. Buscar por nome, por endereço exato, por link de convite, ou não ter busca? A equipe pode não querer aparecer?
- **Pedido de entrada:** quem aprova, com qual papel, como o admin fica sabendo (envio de e-mail e notificações estão fora de escopo), e se quem pediu pode cancelar ou pedir de novo depois de recusado.
- **`OWNER_EMAIL`:** ainda tem função com a criação aberta?
- **Isolamento entre equipes:** passa a separar desconhecidos. Auditar as consultas filtradas por equipe, os tokens de ingestão e as conexões antes de abrir.
- **Trechos que supõem uma equipe só:** a religação e o aceite de convite consultam sem filtro por equipe de propósito (`me.service.ts`); conferir também a unicidade dos endereços (slug) de equipe e projeto.
- **Abuso:** com o app publicado (fase 3), qualquer conta Google criaria equipes. Ver limite de criação e de pedidos, e se a abertura precisa de uma chave de liga e desliga. Decidir antes de divulgar o endereço.
- **Google:** conferir se a tela de consentimento em produção aceita qualquer conta, e não só os usuários de teste.
- **Telas:** substitui "Crie a equipe" e "Você não tem acesso a esta equipe"; ver a relação com a troca de conta e com o menu do usuário ([navegação 04](../navegacao/04-menu-do-usuario.md)).
