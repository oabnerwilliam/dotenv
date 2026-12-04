# 21 — Limites da troca de conta

**Estado:** a fazer · **Depende de:** 17 · **Spec:** [troca de conta](../../superpowers/specs/2026-11-29-troca-de-conta-design.md) · **Origem:** revisão do PR da história 17, decidido na revisão das pendências de 2026-12-01

Como quem usa um computador compartilhado, quero que sair encerre mesmo a minha conta no navegador.

## Problema
1. Sem rede e com o token vencido, a saída leva cerca de 30 s. Nesse tempo as outras abas ainda listam a conta que está saindo, e fechar ou recarregar a aba a deixa salva no navegador (`apps/web/src/lib/accountActions.ts`, `lib/supabase.ts`).
2. Uma sessão pode ficar guardada fora da lista (ninguém a vê nem encerra) se a aba fechar entre a volta do Google e o registro da conta, ou durante a revogação da chave antiga de uma conta repetida. Uma varredura no boot resolveria (`apps/web/src/lib/accounts.ts`, `lib/auth.tsx`).
3. Com uma conta só e duas abas, "Sair" numa delas não impede a outra de guardar o endereço em que estava: quem entrar por ela, mesmo com outra conta, cai nessa página. Os dados continuam protegidos pela API (`apps/web/src/lib/auth.tsx`, `app/RequireMember.tsx`).

## Critérios de aceite
- [ ] Depois de "Sair", a conta não fica salva no navegador nem listada nas outras abas, mesmo sem rede ou fechando a aba.
- [ ] Nenhuma sessão fica guardada fora da lista de contas depois que o app é aberto.
- [ ] O endereço de uma conta não é levado para outra, também entre abas; sessão expirada continua voltando à página em que estava.

## Plano de implementação
A escrever pelo `planejador`, com o desenho da varredura no boot.
