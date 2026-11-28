# 14 — Erros e estados

**Estado:** a fazer · **Depende de:** 13 · **Origem:** sugestões das revisões (PRs #3, #5, #9, #10 e #11)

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
- [ ] Quem perdeu o acesso vai a "sem permissão" na primeira recusa do servidor, mesmo que a nova consulta da conta falhe.
- [ ] Se um convite falhar com outro texto já digitado no campo E-mail, o campo fica sem marca de erro e um aviso acima do botão cita o e-mail enviado e o motivo. Com o campo inalterado, o erro aparece como hoje.

## Fora de escopo
Divisão do pacote por rota, prazo nas requisições e o restante das pendências registradas na história 12.

## Registrado na revisão da história 13
O planejador transforma em critério (os que ainda não têm) e etapa. As decisões de comportamento já estão tomadas.
- Criar e renomear projeto enviam duas vezes com duas ativações no mesmo instante (reproduzido em teste): usar a trava por `useRef`, como nas confirmações (`ProjectCreateModal`, `ProjectRenameModal`).
- Depois de criar a equipe pelo teclado, nada fica focado em `/p/:slug` (`CreateTeamPage`).
- "Continuar com Google" usa `disabled` e perde o foco no envio (`LoginPage`, `COMPONENTS.md`, `SCREENS.md`).
- **Decidido em 2026-11-28 (ir a "sem permissão"):** quem é removido por outra pessoa, ou perde a resposta do próprio `DELETE`, continua vendo a casca se o `/me` seguinte falhar (`lib/queryClient.ts`, `RequireMember`). A recusa `NOT_INVITED` já deve levar à tela "sem permissão".
- **Decidido em 2026-11-28 (aviso com o e-mail):** a falha de um convite marca o campo com o erro do e-mail anterior quando outro já está sendo digitado (`InviteForm`). Mostrar o aviso acima do botão, citando o e-mail enviado e o motivo, sem marcar o campo; o texto entra no `SCREENS.md`.
- Teste intermitente (era da história 12, PR #10): em `db.int-spec.ts`, "o servidor cancela uma consulta demorada em transação, e o que vem depois é gravado" falha com a máquina carregada (`Query read timeout` no lugar de `statement timeout`; só 500 ms entre os dois prazos).

## Vindo das pendências
- PR #10: a tela `/equipe/membros` não aparece se a lista de projetos falhar, embora não dependa de um projeto (`app/layout/AppShell.tsx`).

## Plano de implementação

Escrito contra a `main` (`036a636`). O planejador confere antes de começar. Textos alterados entram em `docs/design/docs/SCREENS.md`; não há tela nova.

### Tarefa 1 — API e contratos [back]
**Arquivos:** `packages/shared/src/team.ts`, `apps/api/src/common/{lock-team,error.filter}.ts`, `apps/api/test/{errors,members-resilience}.int-spec.ts`
- [ ] `team.test`: `nameSchema` recusa `U+115F`, `U+1160`, `U+2800`, `U+3164`, `U+FFA0` e substituto solto; `sanitizeName` os remove. Nomes com acentos e emojis simples continuam aceitos.
- [ ] int-spec: com a trava presa além do prazo, 409 `CONFLICT` "Outra alteração está em andamento. Tente de novo.", nada gravado e a API se recupera. Isto **troca** a expectativa atual de 500 em `members-resilience.int-spec` (convite e `GET /me`). Só o cancelamento por prazo (`57014`) na trava vira 409; os demais erros continuam 500.
- [ ] int-spec: `Content-Encoding: gzip` com bytes inválidos. Reproduzir o 500 primeiro e reconhecer o erro pelo formato observado, sem passar a aceitar qualquer erro que só tenha `status`.
- [ ] Commits `fix(shared): recusar nomes em branco` e `fix(api): erros de trava e de corpo`.

### Tarefa 2 — Mensagens [front]
**Arquivos:** `app/layout/SessionError.tsx`, `app/RequireMember.tsx`, `pages/CreateTeamPage.tsx`, `features/projects/ProjectCreateModal.tsx`, `SCREENS.md`
- [ ] Testes: `/me` com 429 mostra "Muitas requisições. Aguarde um instante e tente de novo."; endereço vazio mostra "Informe o endereço."; endereço fora do formato mostra "Use letras minúsculas, números e hífens, sem hífen no começo ou no fim.", nas duas telas.
- [ ] Commit `fix(web): mensagens de erro`.

### Tarefa 3 — Estado na tela [front]
**Arquivos:** `lib/{auth.tsx,returnPath.ts}`, `app/RequireMember.tsx`, `pages/{CreateTeamPage,HomePage}.tsx`, `features/projects/useProjectMutations.ts`
- [ ] Testes (vermelho primeiro), um por critério.
- [ ] "Sair": apagar só o destino não basta, porque o guard o grava de novo ao ver a sessão acabar. Marcar a saída voluntária para o guard não gravar.
- [ ] "Criar equipe": a gravação no cache vai para o `onSuccess` do `mutate`, que o React Query não chama depois que a tela desmonta.
- [ ] `useCreateProject`: `onError` com 409 chama `refresh()`.
- [ ] `HomePage`: não redirecionar enquanto o modal estiver aberto.
- [ ] Commit `fix(web): estado ao sair e ao criar`.

### Tarefa 4 — Proteções e limpeza [back]
**Arquivos:** `eslint.config.mjs`, `supabase/config.toml`, `lib/termos.ts`, `pages/dev/Vitrine.tsx`, `components/ui/Avatar.tsx`
- [ ] Seletores de `Property` para `dangerouslySetInnerHTML` (chave como identificador e como texto); conferir com um arquivo temporário que o lint falha.
- [ ] `auto_expose_new_tables = false`; reiniciar o Supabase e rodar os testes de integração e e2e.
- [ ] `TERMO_EQUIPE_TITULO` derivado de `TERMO_EQUIPE`; a vitrine usa a constante.
- [ ] `Avatar`: teste com nome em forma decomposta (NFD); `normalize('NFC')` antes de tirar as iniciais.
- [ ] Commit `chore: reforço de lint, Supabase local e limpezas`.

### Revisor e homologador
Mensagens nas telas de equipe e projeto; sair e entrar de novo na mesma aba.
