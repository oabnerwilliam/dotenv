# ADR 0005 — Uma sessão do Supabase por conta no navegador

**Estado:** aceita (história 17) · **Data:** 2026-11-29

## Contexto
A troca rápida de conta precisa manter várias pessoas logadas no mesmo navegador. O `supabase-js` guarda uma sessão por `storageKey`, e o app tinha um cliente só, em `env.auth`. A decisão foi tomada pelo autor no [documento da troca de conta](../superpowers/specs/2026-11-29-troca-de-conta-design.md).

## Decisão
- Cada conta tem a própria `storageKey`; a primeira continua em `env.auth`. A lista `env.contas` diz qual é a atual e não guarda token.
- Cada página tem um cliente só, o da conta atual, escolhido antes de ele ser criado. Trocar de conta recarrega a página, o que zera cache e estado da anterior.
- Clientes auxiliares (começar a adicionar, encerrar uma conta parada) não leem a URL (`detectSessionInUrl: false`).
- As abas se acertam pelo evento `storage` da lista, porque o canal do `supabase-js` é separado por chave.
- A API e o banco não mudam.

## Alternativas
- **Um cliente e um cofre próprio com os tokens:** troca sem recarregar, mas é código sensível nosso, e uma cópia velha de token derruba a conta.
- **Sessões em cookie, geridas pela API:** o JavaScript não leria o token, mas contraria a spec e exige sessão e CSRF na API.

## Riscos e limites
- Um XSS lê a sessão de todas as contas salvas, não só a atual. A defesa continua sendo a CSP e a proibição de `dangerouslySetInnerHTML`.
- Quem usar o navegador depois pode usar as contas salvas; "Sair de todas as contas" limpa tudo.
- Conta parada não renova o token; se a renovação for recusada na próxima troca, ela sai da lista.
