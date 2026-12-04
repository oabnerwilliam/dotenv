# 17 — Troca rápida de conta

**Estado:** concluída · **Depende de:** 03, 05 · **Spec:** [troca de conta](../../superpowers/specs/2026-11-29-troca-de-conta-design.md) (fonte do comportamento), §8 e segurança da fase 1 · **Telas:** `App-Menu-Equipe-Fase1` (adaptar) · **Origem:** pedido do usuário de 2026-11-28 (saiu de `pendencias.md`)

Como pessoa que usa mais de uma conta no mesmo navegador, quero trocar entre elas pelo menu da equipe, com um clique e sem passar pelo Google.

## Critérios de aceite
- [x] O menu da equipe lista as contas salvas (nome e e-mail). A conta em uso aparece marcada, não só por cor; as demais são itens do menu com alvo de 44px ou mais, teclado e leitor de tela.
- [x] Com uma conta só, o menu ganha apenas "Adicionar conta".
- [x] Escolher outra conta torna-a a atual e recarrega a página em `/`.
- [x] "Adicionar conta" vai ao Google com a tela de escolha de conta. Na volta, a conta nova é a atual, em `/`.
- [x] Desistir no Google, ou o login falhar, mantém a conta anterior sem perder nada. Com `error` no retorno, um aviso diz que não foi possível adicionar.
- [x] Adicionar uma conta já salva não duplica: vale a sessão nova, e ela vira a atual.
- [x] No máximo 5 contas. No limite, "Adicionar conta" fica desabilitado, com o motivo escrito.
- [x] "Sair" remove só a conta atual e passa à usada mais recentemente; sem outra, vai ao login. Vale no menu, em sem permissão, em criar equipe e no erro de sessão.
- [x] "Sair de todas as contas" aparece só com 2 ou mais contas, encerra todas as sessões deste navegador e vai ao login.
- [x] Trocar, adicionar e sair não levam o destino guardado de uma conta para outra.
- [x] Sessão que acaba sozinha (expirada ou recusada pela API): a conta sai da lista e a pessoa vai ao login; as outras continuam salvas e voltam ao menu depois que ela entrar.
- [x] Quando a conta atual muda, as demais abas recarregam em `/` e passam a usar a mesma conta.
- [x] "Continuar com Google", no login, também pede a escolha de conta.
- [x] Quem já está logado continua logado (a primeira conta usa `env.auth`). A lista (`env.contas`) não guarda token.
- [x] Lista ilegível ou armazenamento bloqueado: o app funciona com uma conta só, como hoje.

## Fora de escopo
Várias equipes por pessoa; equipe, avisos ou contadores por conta na lista; contas na tela de login; contas diferentes em abas diferentes; qualquer mudança na API, no banco ou em `packages/shared`.

## Plano de implementação

Conferido contra a branch `feat/17-troca-de-conta` (a partir de `5c2e57a`). Versões instaladas: `@supabase/supabase-js` e `auth-js` 2.119.2, `radix-ui` 1.8, `react-router` 7.18, `zod` 4, `zustand` 5. Caminhos do web relativos a `apps/web/src/`.

### O que foi conferido no `supabase-js` instalado
| Premissa | Resultado (`auth-js/src/GoTrueClient.ts` e `lib/helpers.ts`) |
|---|---|
| Cada `storageKey` é isolado | A sessão fica em `<chave>`; o verificador PKCE em `<chave>-code-verifier`, `<chave>-flow-<id>-code-verifier` e `<chave>-flows-code-verifier`. |
| Verificador na volta do Google | `appendPkceFlowIdToRedirects` vem desligado: vale `<chave>-code-verifier`. O login precisa começar num cliente com a **mesma chave** que o app usará na volta. |
| Abas | O `BroadcastChannel` tem o nome da chave. Clientes de chaves diferentes não se avisam: a troca de conta precisa do evento `storage` de `env.contas`. |
| Código na URL com mais de um cliente | O `?code=` só é consumido por quem tem verificador na própria chave, mas `?error=` é tratado por qualquer cliente. **Todo cliente auxiliar leva `detectSessionInUrl: false`.** |
| Falha ao ler a URL | A sessão guardada não é apagada. |
| `signOut({ scope: 'local' })` | Apaga a cópia local antes de chamar o servidor. Com o token vencido, tenta renovar antes; sem rede, repete por até cerca de 30 s e só então apaga. Pode lançar erro: depois dele, apagar a chave por garantia. |
| Conta parada com token vencido | O `signOut` renova antes de revogar; não é preciso cuidado extra. |
| Sessão que acaba | `SIGNED_OUT` pode ser disparado antes de alguém assinar, e `INITIAL_SESSION` vem nulo também por falta de rede (a sessão continua guardada). O sinal de "acabou" é: sessão nula **e** nada guardado na chave. |
| Descartar um cliente | `client.auth.dispose()` fecha o canal e o temporizador. Duas instâncias na mesma chave geram aviso: na chave ativa, usar sempre o cliente principal. |
| `prompt=select_account` | `queryParams` vai para a URL do Supabase, e o servidor repassa os parâmetros não reservados ao provedor ([`external.go`](https://github.com/supabase/auth/blob/master/internal/api/external.go)). |

### Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `lib/accounts.ts` (novo) | Só armazenamento, sem `supabase-js`: lista `env.contas` (schema Zod local), registrar, duplicada, limite, próxima, definir atual, remover, chave nova, apagar sessões guardadas, nota do login em andamento, marca de falha e `bootAccount(url)`. Nunca lança por armazenamento bloqueado. |
| `lib/supabase.ts` | `activeAccount` (resultado do boot), `createAuthClient(chave, opções)`, cliente principal, `endLocalSession()`, `endStoredSession(chave)` (cliente temporário para as demais). |
| `lib/accountActions.ts` (novo) | `switchAccount`, `addAccount`, `signOutCurrent`, `signOutAll`. |
| `lib/navigation.ts` (novo) | `restartApp(path?)`: `location.replace(path)` ou `location.reload()`. Módulo à parte para os testes simularem. |
| `lib/useAccountNotice.ts` (novo) | Store Zustand do aviso "não foi possível adicionar". |
| `lib/auth.tsx` | Registra a conta, trata sessão que acabou, aba desatualizada e volta pelo cache do navegador; `signInWithGoogle` pede a escolha de conta; `useSignOut` usa `signOutCurrent`; `useSignOutAll`. |
| `pages/AuthCallbackPage.tsx` | Sucesso, desistência e falha ao adicionar. |
| `app/layout/TeamMenu.tsx` e `app/layout/AccountMenuItems.tsx` (novo) | Contas, "Adicionar conta", "Sair" e "Sair de todas as contas". A lista é lida ao abrir o menu. |
| `app/layout/AccountNotice.tsx` (novo) e `AppShell.tsx` | Aviso de falha, na posição do desenho. |
| `test/session.ts`, `test/setup.ts` | Semear várias contas; reiniciar o store do aviso. |
| `e2e/accounts.spec.ts` (novo), `e2e/support/login.ts` | Ponta a ponta e `addSavedAccount`. |
| `docs/design/` | Pelo designer (Tarefa 0). |

Sem mudança: `lib/api.ts` (cada página tem um cliente só; o 401 já encerra a sessão dele, e o `auth.tsx` retira a conta), `lib/returnPath.ts`, `SignOutButton.tsx`, `SessionError.tsx`, `NoAccessPage.tsx`, `CreateTeamPage.tsx`, `LoginPage.tsx` (herdam o comportamento por `useSignOut` e `signInWithGoogle`).

### Contratos
**Nenhum entre back e front:** sem rota, schema em `packages/shared` ou `ErrorCode` novo. Não há tarefa para o dev-back.

Contratos do front:
```ts
// lib/accounts.ts
ACCOUNTS_KEY = 'env.contas'; DEFAULT_KEY = 'env.auth'; MAX_ACCOUNTS = 5
// chave nova: `env.auth.` + 32 hex de crypto.getRandomValues (randomUUID exige HTTPS)
accountListSchema = {
  current: storageKey,          // /^env\.auth(\.[0-9a-f]{32})?$/
  accounts: { storageKey, id: string, name: string, email: string, lastUsedAt: number }[] }

readAccounts(): AccountList | null          // null: ausente, ilegível ou bloqueado
savedAccounts(): Account[]                  // as que ainda têm sessão guardada (e a atual), na ordem de entrada
rememberAccount(key, user, { adding }): { accepted: boolean, retired: string[] }
nextAccount(exceptKey): Account | undefined // com sessão guardada, maior lastUsedAt
setCurrentAccount(key): void                // atualiza o lastUsedAt do destino, se salvo
removeAccount(key): void
isStaleAccount(active): boolean             // !adding e a lista existe com current ≠ active.storageKey
clearStoredSession(key): void               // a chave e tudo que começa com `${key}-`
clearAllStoredSessions(): void              // env.auth, env.auth-*, env.auth.*; nunca env.contas
bootAccount(url: URL): { storageKey: string, adding: boolean }
// sessionStorage: 'env.conta-nova' (chave em andamento), 'env.conta-falhou' (marca do aviso)
```

Regras:
1. **Boot** (antes de criar o cliente). Há nota de login em andamento e a URL traz `error` (query ou fragmento): descarta a nota e as chaves dela, marca a falha, usa a atual. Rota `/auth/callback` com `code`: usa a chave da nota, `adding: true`. Qualquer outro caso: descarta em silêncio, usa a atual (sem lista, `env.auth`).
2. **Registrar** (todo evento com sessão): só se `adding`, sem lista, ou `current` igual à chave ativa. Nome: `full_name`, senão `name`, senão o e-mail. Mesmo `id` em outra chave: sai da lista e volta em `retired` (encerrar com `endStoredSession`, fora do retorno do `onAuthStateChange` e sem `await`). Mesma chave com outro `id`: substitui. Sexta conta durante `adding`: `accepted: false`. Com `adding`, vira a atual, apaga a nota e `adding` passa a `false`.
3. **Sessão que acabou:** sessão nula, chave ativa igual à `current`, conta na lista e nada guardado na chave. Há outra conta: `current` recebe uma chave nova, a conta sai, `restartApp()` (mesmo endereço, para o guard guardar o destino como hoje). Não há: a conta sai e nada recarrega (comportamento atual).
4. **Aba desatualizada** (`isStaleAccount`): o `AuthProvider` ignora os eventos do Supabase (sem piscar o login) e, no evento `storage` de `env.contas`, apaga o destino guardado e faz `restartApp('/')`.
5. **Sair:** apaga o destino; `next = nextAccount(chave)`; se houver, `setCurrentAccount(next)`; encerra a sessão; `removeAccount(chave)`; se houver `next`, `restartApp('/')`. Sem `next`, o fluxo é o de hoje.
6. **Sair de todas:** apaga o destino; `setCurrentAccount(chaveNova)`; encerra todas em paralelo, removendo cada uma da lista **depois** de encerrada (se a aba fechar no meio, o que sobrou continua visível); `clearAllStoredSessions()`; `restartApp('/login')`.
7. **Adicionar:** nada a fazer no limite. Grava a nota (se o `sessionStorage` falhar, falha o pedido), apaga o destino com `clearReturnPath()` (não `forgetReturnPath`, que continuaria valendo se a pessoa voltasse) e chama `signInWithOAuth` num cliente auxiliar da chave nova, com `prompt: 'select_account'`. Erro: descarta a nota e mostra o aviso.
8. **Menu sem contas:** se a lista não tem a chave ativa (armazenamento bloqueado), o menu fica como hoje, sem "Adicionar conta".

### Ordem e paralelismo
1. **designer** (Tarefa 0) em paralelo com as Tarefas 1 a 4.
2. Tarefas 5 e 6 precisam do desenho. O usuário aprova o desenho do menu antes delas (spec da troca de conta, "Menu").
3. Tarefa 7 e os cinco portões no fim, um por vez.

### Tarefa 0 — Telas [designer]
Adaptar `App-Menu-Equipe-Fase1` e os trechos de menu em `SCREENS.md` (que hoje dizem "Sem Conexões, troca ou criação de equipe") e `COMPONENTS.md`, em desktop e 375px, com dados fictícios. Só componentes e tokens existentes.
- [x] Menu com uma conta: bloco de nome e e-mail como hoje, mais "Adicionar conta" e "Sair".
- [x] Menu com várias contas: conta em uso marcada com `Check` (não só cor; `menuitemradio`, como o `COMPONENTS.md` prevê), demais itens com nome e e-mail em duas linhas, 44px ou mais; ordem das contas; separadores; foco e destaque.
- [x] Limite de 5: "Adicionar conta" desativado com o motivo em texto (padrão de "Configurações sem projeto"; item desativado do Radix é pulado pelas setas, então o texto precisa ficar visível).
- [x] Altura: 5 contas em tela baixa (rolagem do painel) e nomes e e-mails longos em 375px.
- [x] "Sair de todas as contas": posição e ícone, distinta de "Sair".
- [x] Aviso de falha ao adicionar: onde aparece na casca, título e texto (`Banner`), como some e o foco. Nunca mostra o texto do erro vindo da URL.
- [x] Dizer se "Sair" e "Sair de todas" precisam de indicação de andamento (sem rede podem levar cerca de 30 s).
- [x] Conferir se o texto de "sem permissão" ("saia e entre com outra conta") continua bom.

### Tarefa 1 — Lista de contas [dev-front]
`lib/__tests__/accounts.test.ts`

| Teste | Afirma |
|---|---|
| `sem lista, a sessão existente entra como a conta atual` | migração em `env.auth`, com id, nome e e-mail |
| `a lista nunca guarda token` | o texto de `env.contas` não contém `access_token` nem `refresh_token` |
| `usa full_name, depois name, depois o e-mail` | os três casos |
| `mesmo id em outra chave não duplica e devolve a chave antiga` | uma entrada, `retired` |
| `a sexta conta é recusada; a repetida no limite é aceita` | `accepted` |
| `aba de outra conta não altera a lista` | `current` diferente: nada muda |
| `a próxima é a usada mais recentemente e com sessão guardada` | ordem por `lastUsedAt` |
| `remover tira só a conta pedida` | demais intactas |
| `lista ilegível vira ausente e as sessões extras são apagadas` | JSON ruim e formato errado; sobra só `env.auth` |
| `armazenamento bloqueado não lança` | `getItem` e `setItem` lançando |
| `a chave nova tem o formato próprio e não se repete` | regex e duas chamadas |
| `apagar uma chave leva os verificadores e não as outras contas` | `env.auth` não apaga `env.auth.<hex>`; geral preserva `env.contas` |
| `bootAccount` (`it.each`) | `code` no retorno usa a nota; `error` descarta e marca falha; outro endereço descarta em silêncio e limpa o verificador; sem nota usa a atual |

- [x] Testes e código
- [x] Commit `feat: guardar a lista de contas do navegador`

### Tarefa 2 — Um cliente por conta [dev-front]
| Teste | Afirma |
|---|---|
| `lib/__tests__/supabaseAccount.test.ts`: `o cliente usa a chave da conta atual` | lista semeada antes do `import`; `getSession` lê a outra chave |
| `encerrar uma conta parada revoga no servidor e apaga só a chave dela` | logout `local` com o token dela; a atual intacta |
| `com o servidor falhando, a cópia local é apagada` | 500 e `signOut` lançando |

- [x] Testes e código
- [x] Commit `feat: criar o cliente do Supabase pela conta atual`

### Tarefa 3 — Sessão, registro e abas [dev-front]
`lib/__tests__/auth.test.tsx` e `app/__tests__/accounts.test.tsx` (`navigation` simulado).

| Teste | Afirma |
|---|---|
| `entrar registra a conta` | entrada em `env.contas` |
| `sessão que acaba com outra conta salva retira a atual e recarrega no mesmo endereço` | `current` é chave nova, a outra continua, `restartApp()` sem endereço |
| `sessão que acaba na única conta leva ao login sem recarregar` | comportamento atual e lista vazia |
| `sem rede, sessão guardada não é retirada` | token vencido e renovação com erro de rede: conta continua |
| `conta que acabou com o app fechado também é retirada` | atual listada sem sessão guardada |
| `troca em outra aba apaga o destino e recarrega em /` | evento `storage` |
| `aba desatualizada ignora o SIGNED_OUT` | não vai ao login nem mexe na lista |
| `voltar do Google pelo cache descarta o login em andamento` | `pageshow` com `persisted` |
| `Continuar com Google pede a escolha de conta` | ajusta o teste de `signInWithGoogle` (`queryParams`) |

- [x] Testes e código
- [x] Commit junto com a Tarefa 4: `feat: acompanhar, trocar e sair das contas salvas`

### Tarefa 4 — Trocar e sair [dev-front]
`lib/__tests__/accountActions.test.ts` e `app/__tests__/accounts.test.tsx`

| Teste | Afirma |
|---|---|
| `trocar define a atual, apaga o destino e recarrega em /` | sem logout |
| `sair com outra conta encerra só a atual e passa à mais recente` | escopo `local`, `restartApp('/')`, a tela de login não aparece |
| `sair na única conta vai ao login sem recarregar` | testes atuais do menu continuam verdes |
| `sair de todas encerra cada sessão e vai ao login` | um logout por conta, nenhuma chave `env.auth*`, lista vazia, `restartApp('/login')` |
| `sair de todas com o servidor falhando limpa tudo` | 500 |
| `Sair de sem permissão, criar equipe e erro de sessão volta à conta anterior` | `it.each` nas três telas |

- [x] Testes e código
- [x] Commit junto com a Tarefa 3

### Tarefa 5 — Adicionar conta e retorno [dev-front]
Os casos de boot ficam em arquivos próprios (o cliente lê o endereço ao ser criado), como `pkceReturn.test.tsx`.

| Teste | Afirma |
|---|---|
| `accountActions`: `adicionar vai ao Google com chave nova e escolha de conta` | URL com `prompt=select_account`; verificador na chave nova; nota gravada; `env.auth` intacta |
| `no limite, adicionar não faz nada` | sem nota nem redirecionamento |
| `falha ao iniciar descarta a nota e mostra o aviso` | |
| `pages/__tests__/addAccountReturn.test.tsx`: `a conta nova vira a atual, em /` | troca com o verificador da chave nova; destino antigo ignorado; duas contas |
| `pages/__tests__/addAccountDuplicate.test.tsx`: `conta repetida fica uma vez, com a sessão nova` | chave antiga encerrada |
| `pages/__tests__/addAccountFailure.test.tsx`: `falha na troca do código volta à anterior com aviso` | nota e chaves novas apagadas, `restartApp('/')`, anterior intacta |
| `pages/__tests__/addAccountDenied.test.tsx`: `erro no retorno mantém a conta e avisa` | vai a `/`, aviso com texto fixo, nada do texto da URL |
| `AuthCallbackPage`: `erro no retorno sem sessão anterior leva ao login` | faixa atual; a marca do aviso é apagada |
| `app/layout/__tests__/AccountNotice.test.tsx`: `o aviso aparece uma vez` | não volta depois de remontar |

- [x] Testes e código

### Tarefa 6 — Menu [dev-front]
`app/layout/__tests__/TeamMenu.test.tsx`

| Teste | Afirma |
|---|---|
| `com uma conta, ganha só Adicionar conta` | lista atual de itens mais o novo; sem "Sair de todas" |
| `com várias, marca a atual e oferece as outras` | `menuitemradio` com `aria-checked`, nome e e-mail, ícone `aria-hidden` |
| `escolher outra conta troca; escolher a atual não recarrega` | `restartApp` |
| `pelo teclado, setas e Enter trocam` | |
| `no limite, Adicionar conta fica desativado com o motivo` | `aria-disabled` e texto |
| `Sair de todas só com 2 ou mais` | e aciona a saída de todas |
| `sem armazenamento, o menu fica como antes` | sem "Adicionar conta" |

- [x] Testes e código

### Tarefa 7 — Ponta a ponta [dev-front]
`addSavedAccount(page, user)` grava a sessão de `createTestSession` numa chave `env.auth.<hex>` e a entrada em `env.contas`, deixando a atual como está (a página já precisa ter registrado a primeira). Usuários fictícios `@acme.example`: a dona (membro) e uma pessoa de fora. Nos testes com várias contas, "Sair" com `exact: true`.

| Teste (`e2e/accounts.spec.ts`) | Afirma |
|---|---|
| `trocar de conta e sair volta à anterior` | menu, "sem permissão" com o e-mail da outra, "Sair", board da dona; a conta removida sai do menu |
| `a segunda aba acompanha a troca` | duas páginas no mesmo contexto; a outra vai à tela da conta nova |
| `sair de todas limpa o navegador` | `/login`, nenhuma chave `env.auth*`, recarregar não entra |
| `o menu com contas é acessível e cabe em 375px` | `expectAccessibleScreen` e sem rolagem horizontal |

- [x] Testes e código

O Google fica fora do e2e. O homologador usa as duas contas de teste semeadas no navegador; "Adicionar conta" ele confere só até a saída para o Google.

### Ajustes na implementação (Tarefas 5 a 7)
O plano é anterior ao desenho. O que mudou em relação a ele:
- `SignOutButton.tsx`, `SessionError.tsx`, `NoAccessPage.tsx` e `CreateTeamPage.tsx` mudaram: andamento "Saindo…" e texto de sem permissão.
- Arquivos novos: `lib/useSigningOut.ts` (saída em andamento) e `app/layout/menuItem.tsx` (estilo comum dos itens).
- `lib/api.ts` mudou: durante a saída, um pedido sem token não é enviado (voltaria como erro falso na tela que está saindo).
- Durante a saída, a própria aba não reage à mudança da lista: quem recarrega é a saída, ao terminar.
- D2 e D3 ficam em `abandonAddedAccount`. Sem conta anterior com sessão, recarrega em `/auth/callback?error=add_account`, que leva ao login com a faixa de lá.
- `useSignOutAll` não foi criado: sair de todas sempre recarrega, sem cache a limpar.

Correções da revisão:
- `CreateTeamPage.tsx`: durante a saída, "Criar equipe" fica com `aria-disabled` e o formulário não envia.
- `lib/returnPath.ts`: recarregar no meio de uma saída fazia o próximo login herdar o destino, porque o "não guardar" vivia só em memória. A nota `env.saindo` (`sessionStorage`) atravessa a recarga e some quando a tela de login aparece ou alguém entra.

### Decisões do planejamento
Propostas pelo planejador para o orquestrador confirmar.

| # | Assunto | Proposta |
|---|---|---|
| D1 | Sair ou expirar sem outra conta salva | A chave da página continua como a do próximo login, sem recarregar (hoje). "Nunca reaproveitadas" vale para contas **adicionadas**. |
| D2 | A troca do código falha sem `error` na URL | Conta como "o login falhar": volta à anterior com o mesmo aviso. |
| D3 | Duas abas adicionando e passando de 5 | A que voltar depois é encerrada, com o aviso de falha. |
| D4 | Lista ilegível | Vale `env.auth`, as sessões das outras chaves são apagadas (não sobram tokens fora de alcance) e a lista é refeita. |

### Para o usuário decidir
- **Computador compartilhado depois de uma sessão expirar.** Pelo documento aprovado, as outras contas continuam salvas e aparecem no menu de quem entrar em seguida, **mesmo que seja outra pessoa**, que poderá usá-las sem senha. A tela de login não oferece "Sair de todas". Isso encosta no anti-objetivo da fase 1 (dados de uma equipe acessíveis a quem não foi convidado). O plano segue o documento; mudar (por exemplo, apagar as outras se quem entrar não for a conta que expirou) é mudança de comportamento.

### Fora do plano (limites conhecidos)
- Sem rede, trocar para uma conta com token vencido mostra o login até a conexão voltar; a conta continua guardada. Entrar com outra conta nessa tela substitui a entrada, sem revogar a sessão antiga no servidor.
- Sem rede, a sessão removida não é revogada no servidor; a cópia local é apagada.
