# 14 — Erros e estados

**Estado:** a fazer · **Depende de:** 13 · **Origem:** sugestões das revisões (PRs #3, #5, #9, #10 e #11), revisão da história 13 e pendências

Como pessoa usuária, quero mensagens que expliquem o problema e uma tela que não perca o que fiz.

## Critérios de aceite
- [ ] Espera esgotada pela trava da equipe responde um erro que pede para tentar de novo, sem gravar nada.
- [ ] Corpo comprimido corrompido responde 4xx no formato da API.
- [ ] Nomes recusam caracteres que aparecem em branco e substitutos Unicode soltos; o nome vindo do Google é limpo deles.
- [ ] Com 429 no `/me`, a tela mostra a mensagem de muitas requisições.
- [ ] Endereço vazio e endereço com hífen nas pontas têm mensagens que explicam o problema.
- [ ] Depois de "Sair", o próximo login não volta ao endereço anterior; sessão expirada continua voltando.
- [ ] Sair durante "Criar equipe" não grava a resposta no cache.
- [ ] Conflito (409) ao criar projeto atualiza a lista.
- [ ] A chegada de um projeto em segundo plano não fecha "Novo projeto" aberto em `/`.
- [ ] O lint recusa `dangerouslySetInnerHTML` também por objeto (spread e `createElement`).
- [ ] O Supabase local não expõe tabelas novas automaticamente.
- [ ] A tela `/equipe/membros` aparece mesmo se a lista de projetos falhar.
- [ ] Quem perdeu o acesso vai a "sem permissão" na primeira recusa do servidor, mesmo que a nova consulta da conta falhe. (Decidido em 2026-11-28.)
- [ ] Se um convite falhar com outro texto já digitado no campo E-mail, o campo fica sem marca de erro e um aviso acima do botão cita o e-mail enviado e o motivo. Com o campo inalterado, o erro aparece como hoje. (Decidido em 2026-11-28.)
- [ ] Duas ativações no mesmo instante em "Criar projeto" ou em "Salvar" (renomear) enviam um pedido só; depois de uma falha dá para enviar de novo.
- [ ] Depois de criar a equipe, o foco vai ao título da página do projeto.
- [ ] "Continuar com Google" mantém o foco durante o envio e ignora novas ativações.
- [ ] O teste do prazo de consulta no banco passa também com a máquina carregada, e o prazo do servidor continua vencendo antes do prazo do driver.

## Fora de escopo
Divisão do pacote por rota, prazo nas requisições do front e o restante das pendências registradas na história 12.

## Decisão em aberto (perguntar ao usuário)
Vindo das pendências (PR #10): **fechar um modal de projeto durante o envio, e o pedido falhar, não avisa nada.** Pede um aviso fora do modal, ainda não desenhado (`features/projects/*Modal.tsx`).

- Não faz parte dos critérios nem do plano: aumentaria o escopo e pede desenho.
- A implementação não depende da resposta. Se a história terminar sem decisão, a linha volta para `pendencias.md` no mesmo PR.

## Decisões técnicas (planejador, 2026-11-28)
1. **Trava ocupada:** só o cancelamento por prazo (`57014`) dentro do `lockTeam` vira 409 `CONFLICT`. Se o driver desistir antes (`Query read timeout`), continua 500. Efeito no front: o `GET /me` do aceite de convite deixa de ser repetido sozinho (era 500, agora é 4xx) e mostra a tela de falha da conta com "Tentar de novo", com o texto genérico dela.
2. **Prazos do banco:** `query_timeout` sobe de 3000 para 4500 ms; `statement_timeout` fica em 2500 ms. A folga passa de 500 ms para 2 s, abaixo do prazo padrão de transação do Prisma (5 s) e do prazo do teste do `/health` (8 s). Com o banco mudo, o `/health` leva até 4,5 s para responder `down`.
3. **Caracteres em branco** (`U+115F`, `U+1160`, `U+2800`, `U+3164`, `U+FFA0`): no `sanitizeName` viram espaço, para não colar palavras; substitutos soltos somem.
4. **Mensagens de endereço:** passam a morar só no `slugSchema`; as duas telas deixam de substituir o texto.
5. **"Sair":** vale para a aba em que a pessoa clicou. Outra aba aberta continua guardando o endereço dela (limite conhecido, a descartar no PR como caso raro).
6. **`/equipe/membros` sem projetos:** a página não espera a lista. Se a lista falhar, a faixa "Não foi possível carregar os projetos" aparece acima da página, sem o `h1` oculto de falha (a página já tem o dela).
7. **Aviso do convite:** título atual ("Não foi possível criar o convite") e detalhe "O convite para :email falhou. :motivo", com o e-mail normalizado que foi enviado. Qualquer alteração do campo, inclusive apagar, conta como "outro texto". O papel escolhido fica.
8. **Supabase local:** `auto_expose_new_tables = false` só tem efeito quando o banco é criado (CI e instalação nova). Num volume já existente só vale depois de `pnpm exec supabase db reset`, que **apaga os dados de desenvolvimento**: não rodar sem o usuário pedir. `anon` e `authenticated` já estão revogados pela migração da história 03.

## Origem dos itens da revisão 13 e das pendências
| Item | Critério | Tarefa |
|---|---|---|
| Envio duplo em criar e renomear projeto | "Duas ativações…" | 6 |
| Foco depois de criar a equipe | "Depois de criar a equipe…" | 6 |
| "Continuar com Google" perde o foco | "Continuar com Google…" | 7 |
| Casca visível depois de remoção, com `/me` falhando | "Quem perdeu o acesso…" | 5 |
| Erro do convite anterior no campo | "Se um convite falhar…" | 7 |
| Teste intermitente em `db.int-spec` | "O teste do prazo…" | 2 |
| PR #10: membros some se os projetos falham | "A tela `/equipe/membros`…" | 7 |
| PR #10: falha depois de fechar o modal | sem critério (decisão em aberto) | — |

## Plano de implementação

Conferido contra a `main` em `99c8c3b`. Não há tela nova nem componente ou token novo: **não precisa de designer**. Textos alterados entram em `docs/design/docs/`. Sem rota nova, sem migração e sem dependência nova.

### Ordem e paralelismo
- **Tarefa 1** primeiro (contrato em `packages/shared`).
- Depois, em paralelo: **dev-back** faz 2 e 3; **dev-front** faz 4 a 8, nesta ordem (4 e 6 editam `CreateTeamPage`).
- Sem arquivo em comum: o dev-back mexe em `packages/shared`, `apps/api`, `eslint.config.mjs` e `supabase/`; o dev-front, em `apps/web` e `docs/design/`.
- Durante o paralelo, o dev-front roda só os testes do web. Os de integração e e2e dependem do Supabase, que o dev-back reinicia na tarefa 3. Os cinco portões rodam no fim.

### Contratos
| Situação | Resposta ou texto |
|---|---|
| Trava da equipe além do prazo | 409 `{ code: 'CONFLICT', message: 'Outra alteração está em andamento. Tente de novo.' }`, sem `fields` |
| Corpo `gzip`, `deflate` ou `br` corrompido | 400 `{ code: 'VALIDATION', message: 'Requisição inválida.' }` |
| `slugSchema`, valor vazio | "Informe o endereço." |
| `slugSchema`, formato | "Use letras minúsculas, números e hífens, sem hífen no começo ou no fim." |
| `/me` com 429 (tela) | "Muitas requisições. Aguarde um instante e tente de novo." |

Nenhum `ErrorCode` novo.

### Tarefa 1 — Nomes e endereço [back]
**Arquivos:**
- `packages/shared/src/team.ts`: `nameSchema` e `sanitizeName` (caracteres em branco e substitutos); `slugSchema` com `.min(1, 'Informe o endereço.')` antes do mínimo de 2 e o texto novo de formato.
- `packages/shared/src/__tests__/{team,projects}.test.ts`
- `apps/api/src/auth/__tests__/token-verifier.spec.ts`

- [ ] `team.test` (`it.each` em "nomes recusam…"): cada um de `U+115F`, `U+1160`, `U+2800`, `U+3164`, `U+FFA0`, `\uD800` e `\uDC00` soltos é recusado nos quatro schemas de nome. Acentos e emojis simples (par substituto completo) continuam aceitos.
- [ ] `team.test` `sanitizeName troca os em branco por espaço e remove substitutos soltos`: `'AnaㅤSouza'` vira `'Ana Souza'`; só caracteres em branco vira `''`; `'Atlas 🚀'` fica igual.
- [ ] `token-verifier.spec` `nome do Google só com caracteres em branco vira "Sem nome"`, e um nome com eles no meio sai limpo.
- [ ] `team.test`: a primeira mensagem de `''` é "Informe o endereço."; de `'-acme'`, `'acme-'` e `'Acme'` é o texto de formato. Atualizar a expectativa em `team.test` e `projects.test`.
- [ ] Commit `fix(shared): recusar nomes em branco e explicar o endereço`.

### Tarefa 2 — Erros da API [back]
**Arquivos:**
- `apps/api/src/common/lock-team.ts`: traduz o `57014` da trava em `AppError('CONFLICT', …)`.
- `apps/api/src/common/error.filter.ts`: reconhece o erro de descompressão.
- `apps/api/src/common/__tests__/error.filter.spec.ts`
- `apps/api/test/{errors,members-resilience,db,health}.int-spec.ts`
- `apps/api/src/prisma/prisma.service.ts`: `query_timeout: 4500` e comentário.

- [ ] `members-resilience` (trocar as duas expectativas de 500): `trava presa além do prazo: 409 pede para tentar de novo, nada gravado, e a API se recupera` (convite) e `aceite que estoura o prazo da trava responde 409 e não consome o convite` (`GET /me`). Reproduzir e observar o formato com que o Prisma 7 entrega o `57014` num `$queryRaw` antes de escrever a condição. Outros erros do banco continuam 500.
- [ ] Commit `fix(api): pedir nova tentativa quando a trava da equipe demora`.
- [ ] `errors.int-spec` `corpo comprimido corrompido responde 400 VALIDATION` (`it.each` gzip, deflate, br): enviar bytes inválidos crus com `request.write(...)` (o `send` de um `Buffer` com tipo JSON o serializaria). Ver o 500 primeiro.
- [ ] O `body-parser` 2.4.0 entrega o erro do `zlib` com `status: 400` e `expose: true`, **sem** `type`. Reconhecer por esse conjunto mais `errno` numérico e o `code` do descompressor observado (`Z_…`; o do brotli, conferir na reprodução).
- [ ] `error.filter.spec` `erro só com status e expose continua 500`: sem `type` nem código de descompressão.
- [ ] Commit `fix(api): responder 400 a corpo comprimido corrompido`.
- [ ] `db.int-spec`: o teste atual não muda de asserção (`statement timeout`). Subir o `query_timeout`, ajustar o comentário do `health.int-spec` ("3 s") e rodar a integração três vezes seguidas, uma delas junto com os testes do web.
- [ ] Commit `fix(api): folga entre o prazo do servidor e o do driver`.

### Tarefa 3 — Proteções [back]
**Arquivos:** `eslint.config.mjs`, `supabase/config.toml`, `apps/api/test/rls.int-spec.ts`.

- [ ] Seletores `Property[key.name='dangerouslySetInnerHTML']` e `Property[key.value='dangerouslySetInnerHTML']`, com a mesma mensagem. Conferir com um arquivo temporário em `apps/web/src` (objeto em spread, chave entre aspas e `createElement`) que `pnpm lint` falha nos três; apagar o arquivo.
- [ ] `rls.int-spec` `o Supabase local não expõe tabelas novas`: lê `supabase/config.toml` e exige a linha ativa `auto_expose_new_tables = false` na seção `[api]`. É a configuração que o teste confere, porque o efeito depende de o banco ter sido criado depois dela (decisão técnica 8).
- [ ] Ligar a opção. `pnpm db:stop` e `pnpm db:start` (sem `--no-backup` e sem `db reset`) e rodar integração e e2e. O CI cria o banco do zero e confere o efeito junto com o `rls.int-spec`.
- [ ] Commit `chore: reforçar o lint e fechar tabelas novas no Supabase local`.

### Tarefa 4 — Mensagens [front]
**Arquivos:**
- `app/RequireMember.tsx`: passa `me.error` à tela de falha.
- `app/layout/SessionError.tsx`: texto de 429 quando `status === 429`. Guardar o último erro: durante a nova tentativa o React Query zera `error`, e o texto não pode piscar.
- `pages/CreateTeamPage.tsx` e `features/projects/ProjectCreateModal.tsx`: remover a troca do texto de formato (`addressMessage` e `addressError`).
- `docs/design/docs/SCREENS.md` (Criar equipe, Criar projeto, Sessão) e o texto antigo em `docs/design/screens/{App-Onb-Empresa-Erro,App-Projeto-Novo-Erro}.html`.

(caminhos do web relativos a `apps/web/src/`)

- [ ] `app/__tests__/RequireMember.test` `429 no /me mostra a mensagem de muitas requisições`: faixa com o texto, uma consulta só, e o texto continua durante a nova tentativa. O teste do 500 mantém "Confira sua conexão e tente de novo.".
- [ ] `pages/__tests__/CreateTeamPage.test`: endereço vazio mostra "Informe o endereço."; `-acme` mostra o texto de formato (ajustar o teste atual "endereço fora do formato").
- [ ] `features/projects/__tests__/ProjectCreateModal.test`: os mesmos dois casos no modal (ajustar "erros do formulário aparecem nos campos").
- [ ] Commit `fix(web): mensagens de endereço e de muitas requisições`.

### Tarefa 5 — Saída e perda de acesso [front]
**Arquivos:**
- `lib/returnPath.ts`: marcar a saída voluntária (apaga o destino e faz `saveReturnPath` ignorar) e retomar o registro.
- `lib/auth.tsx`: `useSignOut` marca antes de encerrar; o `AuthProvider` retoma ao montar e quando entra um usuário diferente do anterior (não numa renovação de token). Apagar só o destino não basta: o `GoToLogin` o grava de novo ao ver a sessão acabar.
- `lib/queryClient.ts`: no `NOT_INVITED`, cancelar o `/me` em andamento, gravar `{ state: 'not_invited', email }` (e-mail do `/me` de membro em cache) e depois invalidar. `FORBIDDEN` não muda.

- [ ] `lib/__tests__/returnPath.test`: depois da marca, `saveReturnPath` não grava e o destino antigo some; retomado, volta a gravar.
- [ ] `app/__tests__/RequireMember.test` `depois de "Sair", o login não volta ao endereço anterior`: em `/p/atlas/historico`, sair e conferir `readReturnPath() === '/'`. `entrar de novo e a sessão expirar volta a guardar o destino`. O teste atual "sessão que expira leva ao login" continua passando.
- [ ] `lib/__tests__/queryClient.test` `NOT_INVITED grava "sem convite" no /me` (consulta e mutação; a fixture do membro passa a ter `user.email`); um `/me` em andamento com a resposta antiga não a sobrescreve. A gravação é assíncrona: esperar com `waitFor`.
- [ ] `features/members/__tests__/MemberActions.test` `quem perdeu o acesso vai a "sem permissão" mesmo se o /me falhar`: recusa `NOT_INVITED` com `/me` em 500; caminho `/sem-permissao`, foco no título, sem casca.
- [ ] `features/members/__tests__/MembersPage.test` (ou `ProjectScope.test`): o mesmo quando a recusa vem de uma consulta.
- [ ] Commit `fix(web): sair e perder o acesso`.

### Tarefa 6 — Criar sem perder o estado [front]
**Arquivos:**
- `pages/CreateTeamPage.tsx`: a gravação no cache vai para o `onSuccess` passado ao `mutate` (o React Query não o chama depois que a tela desmonta), precedida de `focusTitleOn` do endereço do projeto padrão.
- `features/projects/useProjectMutations.ts`: `useCreateProject` ganha `onError` que chama `refresh()` no 409.
- `features/projects/{ProjectCreateModal,ProjectRenameModal}.tsx`: trava por `useRef`, conferida dentro do `handleSubmit` e solta só no erro.
- `pages/HomePage.tsx`: não redirecionar com o modal aberto. Ao fechá-lo sem criar, já havendo projeto, chamar `focusTitleOn` do destino, porque o botão de origem some.
- `docs/design/docs/SCREENS.md`: comportamentos acima.

- [ ] `CreateTeamPage.test` `sair durante o envio não grava a resposta no cache`: segurar o `POST`, clicar em "Sair", soltar; nada em `queryKeys.me('user-alex')` com estado `member` e o caminho segue em `/login`.
- [ ] `CreateTeamPage.test` `criada a equipe pelo teclado, o foco vai ao título do projeto`.
- [ ] `ProjectCreateModal.test` `409 atualiza a lista`: o projeto criado por outra pessoa aparece no menu, o modal fica aberto com o erro no campo.
- [ ] `ProjectCreateModal.test` e `ProjectRenameModal.test` `dois envios no mesmo instante mandam um pedido só` (dois `fireEvent.click` sem esperar); `depois de falhar, dá para enviar de novo`.
- [ ] `HomePage.test` `projeto que chega em segundo plano não fecha "Novo projeto"`: refazer a consulta com o modal aberto; diálogo e texto digitado continuam, caminho `/`. `fechar então leva ao projeto, com o foco no título`.
- [ ] `HomePage.test`: o mesmo com o modal aberto pelo "Novo projeto" do menu lateral. Esse modal é do `SideNav`; se o teste mostrar que ele fecha ao trocar de rota, subir o estado para o `AppShell` (`app/layout/{AppShell,SideNav}.tsx`).
- [ ] Commit `fix(web): estado ao criar equipe e projeto`.

### Tarefa 7 — Membros, convite e login [front]
**Arquivos:**
- `app/layout/AppShell.tsx`: em `/equipe/membros`, mostrar o conteúdo sem depender da lista e sem o esqueleto de projetos.
- `features/projects/ProjectsStates.tsx`: `ProjectsError` sem o `h1` quando a página já tem um.
- `features/members/InviteForm.tsx`: no erro, se `getValues('email')` difere do enviado, focar o e-mail, limpar as marcas (`reset(getValues(), { keepDefaultValues: true })`) e pôr o aviso em `errors.root`; senão, como hoje.
- `pages/LoginPage.tsx`: `aria-disabled` no lugar de `disabled`; trava por `useRef`, solta na falha e na volta pelo cache do navegador.
- `docs/design/docs/SCREENS.md` (Login, Casca/Estados, Convite) e `COMPONENTS.md` (Button: incluir "Continuar com Google" nas exceções).

- [ ] `app/layout/__tests__/AppShell.test` `membros aparece com a lista de projetos falhando`: lista de pessoas na tela, faixa de projetos, um único `h1` ("Membros"). `membros aparece enquanto os projetos carregam`. O teste de recuperação de foco em `ProjectScope.test` ("nos membros") continua passando.
- [ ] `features/members/__tests__/InviteForm.test` `falha com outro e-mail digitado avisa acima do botão, sem marcar o campo` (`it.each`: 409 com `fields`, 500, sem resposta, e texto pela metade): aviso com o e-mail enviado e o motivo, sem `aria-invalid`, texto novo e papel mantidos. Os testes atuais cobrem o campo inalterado; ajustar "durante o envio, nem o botão nem o Enter enviam de novo", que apaga o campo.
- [ ] `pages/__tests__/LoginPage.test` `durante o envio o botão mantém o foco e ignora novas ativações`: `aria-disabled="true"`, sem `disabled`, uma chamada com dois cliques no mesmo instante. Ajustar os `toBeDisabled`/`toBeEnabled` atuais.
- [ ] Commit `fix(web): membros sem projetos, aviso do convite e foco no login`.

### Tarefa 8 — Limpezas [front]
**Arquivos:** `lib/termos.ts`, `pages/dev/Vitrine.tsx`, `components/ui/Avatar.tsx`.

- [ ] `TERMO_EQUIPE_TITULO` derivado de `TERMO_EQUIPE`; a vitrine usa a constante no rótulo "Endereço da equipe". Teste em `lib/__tests__/termos.test.ts`: o valor é o termo com a inicial maiúscula.
- [ ] `components/ui/__tests__/Avatar.test` `nome em forma decomposta mantém o acento na inicial`: aplicar `normalize('NFC')` antes de tirar as iniciais.
- [ ] Commit `chore(web): termo num lugar só e iniciais acentuadas`.

### Revisor e homologador
- Revisor: o novo reconhecimento no filtro de erros não aceita erro alheio; a condição do 409 não engole outras falhas; `NOT_INVITED` sem laço de consultas.
- Homologador: mensagens nas telas de equipe e projeto; sair e entrar de novo na mesma aba; `/equipe/membros` com `GET /projects` falhando; convite que falha com outro e-mail digitado (também em 375px); foco no login e depois de criar a equipe, pelo teclado; perder o acesso com o app aberto.
