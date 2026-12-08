# 21 — Limites da troca de conta

**Estado:** concluída · **Depende de:** 17 · **Spec:** [troca de conta](../../superpowers/specs/2026-11-29-troca-de-conta-design.md) · **Origem:** revisão do PR da história 17, decidido na revisão das pendências de 2026-12-01

Como quem usa um computador compartilhado, quero que sair encerre mesmo a minha conta no navegador.

## Problema
1. Sem rede e com o token vencido, a saída leva cerca de 30 s. Nesse tempo as outras abas ainda listam a conta que está saindo, e fechar ou recarregar a aba a deixa salva no navegador (`apps/web/src/lib/accountActions.ts`, `lib/supabase.ts`).
2. Uma sessão pode ficar guardada fora da lista (ninguém a vê nem encerra) se a aba fechar entre a volta do Google e o registro da conta, ou durante a revogação da chave antiga de uma conta repetida. Uma varredura no boot resolveria (`apps/web/src/lib/accounts.ts`, `lib/auth.tsx`).
3. Com uma conta só e duas abas, "Sair" numa delas não impede a outra de guardar o endereço em que estava: quem entrar por ela, mesmo com outra conta, cai nessa página. Os dados continuam protegidos pela API (`apps/web/src/lib/auth.tsx`, `app/RequireMember.tsx`).

## Critérios de aceite
- [x] Depois de "Sair", a conta não fica salva no navegador nem listada nas outras abas, mesmo sem rede ou fechando a aba.
- [x] Nenhuma sessão fica guardada fora da lista de contas depois que o app é aberto.
- [x] O endereço de uma conta não é levado para outra, também entre abas; sessão expirada continua voltando à página em que estava.

## Plano de implementação (aprovado em 2026-12-08)
1. **Sair apaga primeiro** (`lib/supabase.ts`, `lib/accountActions.ts`).
   - [x] `endLocalSession` e `endStoredSession` guardam o token de acesso, apagam a sessão do navegador antes de qualquer espera e revogam no servidor com um pedido de prazo curto (`REVOKE_TIMEOUT_MS`, 5 s) que nunca lança. O `signOut` do `supabase-js` fica só para disparar `SIGNED_OUT` na página.
   - [x] `signOutCurrent` e `signOutAll` tiram a conta da lista antes de encerrar.
   - Limite: uma sessão com o token de acesso vencido não é renovada só para ser revogada; ela some do navegador, mas o refresh token só expira sozinho no servidor.
2. **Varredura no boot** (`lib/accounts.ts`, `lib/auth.tsx`).
   - [x] `orphanSessionKeys(chaveAtiva)` acha as sessões guardadas que não estão na lista nem são da página (verificadores PKCE sozinhos ficam de fora: são de um login em andamento).
   - [x] O `AuthProvider` varre depois de `ORPHAN_SWEEP_DELAY_MS` (5 s) e confere de novo `ORPHAN_CONFIRM_DELAY_MS` (2 s) depois: só apaga (e revoga) a sobra que continua fora da lista e igual, para não atingir a conta que outra aba está registrando. Sem lista legível, nada é varrido.
3. **Destino entre abas** (`lib/returnPath.ts`, `lib/accountActions.ts`, `lib/auth.tsx`).
   - [x] Quem sai grava o aviso `env.saiu` (conta ou `all`, com a hora) antes de encerrar; as outras abas, no evento `storage`, param de guardar o destino se a saída for da conta delas. A sessão que expira sozinha não grava o aviso e continua voltando à página em que estava.

## Limites conhecidos
- A varredura roda uma vez por carga de página, 5 s depois de abrir.
- Outra aba na mesma chave, com renovação de token em curso, pode regravar a sessão depois de a aba que saiu apagá-la (o `supabase-js` só protege dentro da própria aba); a varredura pega essa sobra na próxima carga.
- Sem rede, o botão "Sair" espera até `REVOKE_TIMEOUT_MS` (5 s) pela revogação no servidor, mas a conta já não está salva nem listada. Se incomodar, não esperar a revogação (o `keepalive` a protege).
- O aviso `env.saiu` fica no `localStorage` (só um texto curto, sem dado pessoal).
