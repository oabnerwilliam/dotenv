# 01b — Tela de escolha e criar equipe aberta

**Estado:** concluída (plano aprovado e entregue em 2026-12-15) · **Branch:** `feat/f4-01b-criar-equipe-aberta` · **Depende de:** 01a · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nova · **Parte da:** [01](01-entrar-ou-criar-equipe.md)

Como pessoa que entrou com o Google e não tem equipe, quero escolher entre entrar em uma equipe e criar a minha, e criar a minha, para usar o app sem ser o dono dele nem ter sido convidada.

## Decisões do planejamento

| Tema                  | Decisão                                                                                                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-mail não verificado | **Estado à parte** (decisão do usuário, 2026-12-15): `no_team` vale só para conta com e-mail verificado; quem não o tem recebe `email_unverified` e vê a tela de sem acesso de hoje, sem nenhuma das opções. Muda a frase "um só estado" da spec: a spec e o ADR são ajustados no mesmo PR. |
| `GET /me`             | `no_team` traz `email` e `canCreateTeam`, calculado no servidor (`OWNER_EMAIL` sem equipe, ou `OPEN_TEAMS` ligada; e o limite de criação ainda não alcançado).                                                                                                                              |
| Quem pode criar       | `OWNER_EMAIL` dispensa a chave `OPEN_TEAMS`, não o limite. Os demais precisam da chave. Sem permissão: 403. Passou do limite: 429.                                                                                                                                                          |
| Limite                | Contado por `createdById` na mesma transação, sem trava extra: não há equipe para travar, e a unicidade de `memberships.user_id` já impede duas criações simultâneas da mesma pessoa (provado com requisições simultâneas).                                                                 |
| Slug repetido         | 409 com `fields.slug` ("Este endereço já está em uso."). O `P2002` do vínculo continua sendo o 409 de "já faz parte de uma equipe": distingue-se pelo alvo da violação.                                                                                                                     |
| Convites              | O `GET /me` continua aceitando convite sozinho (`acceptInvite`) e religando (`relink`) até a 01c.                                                                                                                                                                                           |
| Chave em produção     | Dupla trava: `config/env.ts` recusa `OPEN_TEAMS` com `NODE_ENV=production`, e o `compose.yml` de produção não repassa a variável. A 01c retira as duas.                                                                                                                                     |
| Rotas do front        | `/onboarding` é a tela de escolha; `/onboarding/equipe` continua sendo o formulário (mesmo endereço de hoje). "Entrar em equipe" não tem rota: opção com selo "Em breve", `aria-disabled` e uma frase explicando. Sem permissão para criar: opção desativada com o motivo.                  |

## Entregas

Ordem, em TDD, commits pequenos.

- [x] **1. Lacunas 1 a 4 de isolamento** (spec, "Lacunas de teste"): só testes, sobre o código atual, conferidos por mutação (sem o filtro por equipe o teste falha).
  - `merge-release.int-spec.ts`: duas equipes configuradas iguais, cada uma usa só a própria conexão e o próprio PR.
  - `ticket-sync.int-spec.ts`: conexão válida nas duas equipes, mesma chave de ticket, a resposta de uma não chega à outra.
  - `deploy-reader`: uma rodada do agendador (`readDue`) com as duas equipes, mesmo repositório e commit.
  - Conexão de código de outra equipe em `listRepositories`, importação, `deploy-reader` e `merge-release`.
- [x] **2. Contrato em `packages/shared`:** `meSchema` perde `needs_team` e `not_invited`; entram `no_team` e `email_unverified`.
- [x] **3. Migração:** sai `teams.singleton` e o índice `teams_singleton_key`; entram `discoverable` (falso) e `created_by_id` (opcional, nulo se a conta sumir; a equipe que já existe fica nula e não conta). RLS continua ligado. Atualizar `two-teams.ts`, `db.int-spec.ts` e os testes que citam `singleton`.
- [x] **4. Variáveis:** `OPEN_TEAMS` (desligada) e `TEAM_CREATION_LIMIT` (3) em `config/env.ts` e `apps/api/.env.example`; a trava com `NODE_ENV=production`. Documentar em `docs/operacao/desenvolvimento.md`.
- [x] **5. `POST /team` aberto** (regras da tabela acima), incluindo a lacuna 5: colisão de slug e criação de uma segunda equipe. Teste com 5 requisições simultâneas da mesma pessoa e do limite.
- [x] **6. `GET /me`** devolve `no_team` ou `email_unverified`; `infra/producao/conferir.mjs` passa a esperar `email_unverified`.
- [x] **7. Front:** `RequireMember`, `router.tsx`, `queryClient.ts`, `useMemberMutations.ts`, `NoAccessPage` (só `email_unverified`), nova tela de escolha, `CreateTeamPage` com o 409 do endereço no campo.
- [x] **8. Design:** HTML da tela de escolha e das variações (opção desativada, "Em breve", carregando/erro, 375px) em `docs/design/screens/`; `SCREENS.md` atualizado.
- [x] **9. Conferir:** `pnpm gates --all` (migração), uso no navegador (desktop e 375px, só teclado), revisão do `revisor`, destino das sugestões.

## Fora desta história

Convites (lista, aceite e recusa), busca, pedidos, "Sair da equipe" e a opção `discoverable` na "Visão geral": tudo da [01c](01c-entrar-em-equipe.md). Toda rota nova exige e-mail verificado (spec, anti-objetivos).
