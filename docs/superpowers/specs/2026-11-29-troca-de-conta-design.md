# Troca rápida de conta

Origem: pendência de 2026-11-28 em `docs/backlog/pendencias.md`.

## Objetivo

Quem usa mais de uma conta no mesmo navegador troca entre elas pelo menu do avatar (desde a navegação 04, o menu do usuário), no canto superior direito, com um clique e sem passar pelo Google.

## Fora do escopo

- Várias equipes por pessoa. Cada conta continua com no máximo uma equipe; trocar de conta pode trocar de equipe.
- Mostrar a equipe de cada conta na lista, avisos ou contadores por conta.
- Contas salvas na tela de login.
- Contas diferentes em abas diferentes ao mesmo tempo.
- Mudança na API ou no banco: cada pedido continua com um token, validado como hoje.

## Abordagens

| Abordagem | A favor | Contra |
|---|---|---|
| **A. Uma sessão do Supabase por conta, cada uma com seu `storageKey`** (escolhida pelo usuário) | O `supabase-js` guarda e renova os tokens; recarregar a página zera todo o estado da conta anterior | A troca recarrega a página |
| B. Um cliente só e um cofre nosso com os tokens das outras contas | Troca sem recarregar | Código sensível nosso; cópia velha de token derruba a conta |
| C. Sessões em cookie, geridas pela API | O JavaScript não lê o token | Contraria a spec; exige sessão e CSRF na API |

## Comportamento

### Menu

```
AC  Acme / acme
──────────────────────
Membros
Configurações
──────────────────────
✓ Ana Souza            ← em uso
  ana@acme.test
  Bruno Lima           ← clicar troca
  bruno@acme.test
+ Adicionar conta
Sair
Sair de todas as contas   ← só com 2 ou mais contas
```

- A conta em uso aparece marcada (não só por cor) e as demais são itens do menu, com alvo de 44px ou mais, teclado e leitor de tela.
- Com uma conta só, o menu ganha apenas "Adicionar conta".
- O desenho final é do designer e volta para o usuário aprovar.

### Ações

| Ação | Resultado |
|---|---|
| Escolher outra conta | Ela passa a ser a atual e a página recarrega em `/` |
| Adicionar conta | Vai ao Google com a tela de escolha de conta. Na volta, a conta nova é a atual, em `/` |
| Desistir no Google, ou o login falhar | Continua na conta anterior, sem perder nada. Com `error` no retorno, avisa que não foi possível adicionar |
| Adicionar uma conta que já está salva | Não duplica: vale a sessão nova, e ela vira a atual |
| Sair | Remove só a conta atual e passa à usada mais recentemente. Sem outra, vai ao login |
| Sair de todas as contas | Encerra todas as sessões deste navegador e vai ao login |

- O limite é de 5 contas. No limite, "Adicionar conta" fica desabilitado, com o motivo escrito.
- "Sair" tem o mesmo comportamento em todas as telas que o oferecem (menu, sem permissão, criar equipe e erro de sessão). Assim, quem adicionar uma conta sem convite volta à anterior saindo.
- Trocar, adicionar e sair não levam o destino guardado de uma conta para outra.
- **Sessão que acaba sozinha** (expirada ou recusada pela API): a conta sai da lista e a pessoa vai ao login, como a spec pede. As outras continuam salvas e voltam ao menu depois que ela entrar.
- **Outras abas:** quando a conta atual muda, as demais abas recarregam em `/` e passam a usar a mesma conta. Um formulário aberto nelas se perde.
- Enquanto a saída acontece, a tela mostra "saindo…" e as outras ações de conta ficam desativadas (desenho aprovado em 2026-11-29; detalhes em `docs/design/docs/SCREENS.md`).
- "Continuar com Google", na tela de login, também passa a pedir a escolha de conta. Sem isso, depois de sair o Google pode voltar direto à mesma conta.

## Como funciona

- **Lista de contas** em `localStorage` (`env.contas`): qual é a atual e, para cada uma, o `storageKey`, o id, o nome, o e-mail e quando foi usada. Nenhum token entra nessa lista.
- A primeira conta mantém o `storageKey` `env.auth`: quem já está logado continua logado, e o e2e segue valendo. As demais usam chaves novas, que nunca são reaproveitadas.
- Na primeira carga sem lista, a sessão existente entra nela.
- `lib/supabase.ts` cria o cliente com a chave da conta atual.
- **Login em andamento:** "Adicionar conta" anota a chave nova no `sessionStorage` (só daquela aba) e vai ao Google. No retorno, o cliente usa essa chave. A conta só entra na lista depois da sessão criada. Se a pessoa voltar sem concluir, a anotação é descartada.
- Remover uma conta chama `signOut({ scope: 'local' })` no cliente daquela chave, que também encerra a sessão no servidor. Se a chamada falhar, a cópia local é apagada do mesmo jeito.
- Lista ilegível ou armazenamento bloqueado: o app funciona com uma conta só, como hoje.

Arquivos prováveis: um novo `apps/web/src/lib/accounts.ts`, `lib/supabase.ts`, `lib/auth.tsx`, `lib/api.ts`, `pages/AuthCallbackPage.tsx` e `app/layout/TeamMenu.tsx`.

## Segurança

- O navegador passa a guardar a sessão de várias contas. Um XSS conseguiria ler todas, não só a atual. A CSP e a proibição de `dangerouslySetInnerHTML` continuam sendo a defesa. Risco aceito ao escolher "contas salvas".
- Em computador compartilhado, "Sair de todas as contas" limpa tudo.
- Nada de uma conta aparece na outra: a troca recarrega a página.
- Quando uma sessão expira, as outras contas continuam salvas: quem entrar em seguida naquele navegador, mesmo que seja outra pessoa, pode usá-las. Risco aceito pelo usuário em 2026-11-29.

## Mudanças na spec da Fase 1

- Tabela de telas, linha "Menu da equipe": Membros, Configurações, contas (trocar e adicionar), Sair e Sair de todas.
- Tabela de segurança: incluir a linha das várias sessões no navegador.

## Testes

- Unitários: lista de contas (migração, duplicada, limite, remoção, lista ilegível), login em andamento concluído, desistido e com erro, e o menu.
- Ponta a ponta com dois usuários fictícios: trocar, sair da atual, sair de todas e a segunda aba acompanhando.
- O Google não entra no e2e; o retorno de "Adicionar conta" é coberto nos unitários, como o PKCE hoje.

## Fica com quem implementa

Nomes de funções, formato das chaves novas, textos curtos de apoio (seguindo o `DESIGN.md`) e a divisão em etapas.
