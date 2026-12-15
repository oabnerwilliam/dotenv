# 01c — Entrar em uma equipe: convites, busca e pedido

**Estado:** em andamento (plano aprovado em 2026-12-15, sessão autônoma) · **Branch:** `feat/f4-01c-entrar-em-equipe` · **Depende de:** 01b · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nova e alterada (Entrar em equipe, Membros, Visão geral, menu) · **Parte da:** [01](01-entrar-ou-criar-equipe.md)

Como pessoa sem equipe, quero aceitar um convite ou achar uma equipe pelo nome e pedir para entrar, para fazer parte dela com a aprovação de um admin.

## Decisões do planejamento

| Tema | Decisão |
|---|---|
| Limite por conta | **Em memória, por instância** da API (decidido em 2026-12-15). Produção roda uma API só; com mais de uma, o limite real fica multiplicado e passa para o banco. Escrito no guia de operação. O limite de pedidos por equipe (5 em 24 h) é contado no banco e vale para qualquer número de instâncias. |
| Teto por equipe | **50 convites pendentes e 50 pedidos pendentes** por equipe (decidido em 2026-12-15). Passou: 409 (convite, para o admin) e 429 (pedido, para quem pede). |
| Equipe sem membros | Quem é o único membro pode sair; a equipe fica vazia e **oculta**, com os dados guardados e o endereço ocupado; convites e pedidos pendentes são cancelados (decidido em 2026-12-15). |
| Equipe oculta depois de liberada | Pedidos já pendentes continuam valendo; pedido novo para equipe oculta ou inexistente dá o mesmo 404 (não revela a existência). |
| `GET /me` | `no_team` ganha `inviteCount` e `joinRequest` (o pedido pendente da pessoa, ou `null`); a lista completa vem de `GET /me/invites`. Ajusta a frase da spec ("traz os convites pendentes"): a lista não precisa ir a cada `/me`. `member.team` ganha `discoverable`. |
| Identificar a equipe do pedido | Pelo **endereço** (`slug`, único no mundo e já devolvido pela busca): `POST /join-requests` recebe `{ slug }`. |
| Contador do admin | Consulta própria (`GET /join-requests`) feita pela casca só para admin, a cada 60 s e ao voltar o foco; sem aviso por e-mail (spec). |
| Ordem das gravações | Nas três rotas que criam vínculo (aceitar convite, aprovar pedido, criar equipe): **primeiro** o pedido (linha de `join_requests`), **depois** o vínculo. Ordem igual nas duas pontas evita deadlock entre um aceite e uma aprovação simultâneos. |
| Poda | `canceled` e `rejected` com mais de 30 dias são apagados ao criar um pedido (`decidedAt`/`createdAt`). `approved` fica como registro. |

## Entregas

Em TDD, commits pequenos.

- [ ] **1. Contrato (`packages/shared`):** `meSchema` (`no_team` com `inviteCount` e `joinRequest`; `team.discoverable`), convites recebidos, busca, pedidos, `discoverable`.
- [ ] **2. Migração:** `InviteStatus.declined`; `JoinRequest` com índice único parcial (um `pending` por pessoa), índices e RLS ligado; índice dos convites por e-mail.
- [ ] **3. Limite por conta** (`AccountThrottle`, em memória, relógio injetado) e teste.
- [ ] **4. Convites:** `GET /me/invites`, `POST /me/invites/:id/accept` e `/decline`; o `GET /me` deixa de aceitar sozinho; teto de 50 em `POST /invites`; testes de isolamento.
- [ ] **5. Busca e pedidos:** `GET /teams/search`, `POST /join-requests`, `DELETE /join-requests/:id`; `User` criado no primeiro passo; poda e limite de 5 em 24 h; teto de 50.
- [ ] **6. Admin:** `GET /join-requests`, `approve` (papel), `reject`, `PATCH /team` (`discoverable`); remover alguém cancela os pedidos dele.
- [ ] **7. Sair:** `POST /team/leave`, com a regra do último admin e a equipe vazia.
- [ ] **8. Corridas** com requisições simultâneas: aceite × aprovação, duas aprovações, pedido duplo, sair × remover, criar equipe × aprovar.
- [ ] **9. Trava de produção:** sai a recusa de `OPEN_TEAMS` em `config/env.ts`; o `compose.yml` repassa a variável (padrão `false`); `compose.test.mjs` confere isso; docs de operação.
- [ ] **10. Design:** HTML das telas em `docs/design/screens/` e `SCREENS.md`.
- [ ] **11. Front:** tela de escolha, `/onboarding/entrar`, painel de pedidos em Membros, contador no menu, Visão geral (visibilidade e sair).
- [ ] **12. E2E** do convite e do pedido com aprovação.
- [ ] **13. Conferir:** `pnpm gates --all`, uso no navegador (desktop e 375px, só teclado), `revisor`, destino das sugestões, PR e merge.

## Fora desta história

Transferir a administração com fluxo próprio, e-mail de aviso, link de convite e entrada automática por domínio (spec, "Fora do escopo").
