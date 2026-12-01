# 18 — Correções das pendências

**Estado:** a fazer · **Depende de:** 07 · **Spec:** §5, §6 · **Origem:** revisão das pendências de 2026-12-01

Como membro, quero que pequenas falhas conhecidas sejam corrigidas antes das próximas telas.

## Critérios de aceite
- [ ] Um projeto aceita no máximo 50 ambientes; a tentativa seguinte é recusada pela API com erro claro, mostrado na tela.
- [ ] Equipe sem projeto: fechar "Novo projeto" em `/` durante o envio ainda leva ao projeto criado, com o foco no título.
- [ ] Quem já é membro e tenta criar outra equipe recebe um erro claro (409), não 500, e continua na própria conta.
- [ ] Criar um ambiente pelo "Novo" do board anuncia ":nome criado em Livres.".

## Onde
| Correção | Arquivo | Origem |
|---|---|---|
| Limite de ambientes | `apps/api/src/environments/environments.service.ts` | História 06 (dev-back) |
| Foco no primeiro projeto | `apps/web/src/pages/HomePage.tsx` | PR #18 (homologação) |
| Segunda equipe | `apps/api/src/team/team.service.ts` | PR #19 (revisão) |
| Anúncio do ambiente criado | `apps/web/src/features/board/BoardPage.tsx` | História 07 (designer) |

## Decisões em aberto (resolver no planejamento)
- Se ambientes arquivados contam no limite de 50.

## Fora de escopo
Várias equipes por pessoa.

## Plano de implementação
A escrever pelo `planejador`.
