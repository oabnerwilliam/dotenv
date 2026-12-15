# 01c — Entrar em uma equipe: convites, busca e pedido

**Estado:** a planejar · **Branch:** `feat/f4-01c-entrar-em-equipe` · **Depende de:** 01b · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nova e alterada (Membros, Visão geral, menu) · **Parte da:** [01](01-entrar-ou-criar-equipe.md)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como pessoa sem equipe, quero aceitar um convite ou achar uma equipe pelo nome e pedir para entrar, para fazer parte dela com a aprovação de um admin.

## Direção (spec da fase 4)

- O convite deixa de virar vínculo no `GET /me`: lista para aceitar ou recusar (estado novo `declined`).
- Busca por nome só entre equipes liberadas (`discoverable`), com mínimo de letras, limite de resultados e de requisições.
- Pedido de entrada (`JoinRequest`): um pendente por pessoa, cancelável, sem espera para pedir de novo.
- Admin: lista de pedidos na tela de Membros, contador no menu, aprova escolhendo o papel ou recusa.
- Admin libera ou oculta a equipe na busca (Visão geral).
- Sair da equipe (`POST /team/leave`, botão na Visão geral, com confirmação): o último admin com outros membros não sai sem promover outro.
- Remover alguém cancela também os pedidos pendentes dele naquela equipe.
- Testes de isolamento: convite e pedido de uma equipe nunca alcançam outra; dois convites pendentes de equipes diferentes não entram sozinhos.
- Regras do fluxo da spec ("API"): `User` criado no primeiro passo, aceitar convite ou criar equipe cancela os pedidos pendentes, aprovação de quem já tem vínculo vira 409, convite mostra quem convidou, poda e teto de pedidos. Testes de corrida, como os dos convites.
- Limite de requisições **por conta**: mecanismo novo, com a decisão sobre várias instâncias da API.
- Retira a trava de `OPEN_TEAMS` em produção (01b), no mesmo PR que troca o aceite de convite: a recusa em `config/env.ts`, a ausência da variável em `infra/producao/compose.yml` e o teste `infra/producao/__tests__/compose.test.mjs`, que passa a conferir o contrário.

## A ver no planejamento

- **Sair da equipe** (decidido: entra aqui), com `POST /team/leave` e as regras propostas na spec. Confirmar o desenho, em especial o que acontece com a equipe que fica sem membros.
- Quantos convites pendentes uma equipe pode ter por vez.
- Equipe liberada e depois oculta: o que acontece com pedidos pendentes (proposta: continuam valendo).
