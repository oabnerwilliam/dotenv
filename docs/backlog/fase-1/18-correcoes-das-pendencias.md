# 18 — Correções das pendências

**Estado:** concluída · **Depende de:** 07 · **Spec:** §5, §6 · **Origem:** revisão das pendências de 2026-12-01

Como membro, quero que pequenas falhas conhecidas sejam corrigidas antes das próximas telas.

## Critérios de aceite
- [x] Um projeto aceita no máximo 50 ambientes; a tentativa seguinte é recusada pela API com erro claro, mostrado na tela.
- [x] Equipe sem projeto: fechar "Novo projeto" em `/` durante o envio ainda leva ao projeto criado, com o foco no título.
- [x] Quem já é membro e tenta criar outra equipe recebe um erro claro (409), não 500, e continua na própria conta.
- [x] Criar um ambiente pelo "Novo" do board anuncia ":nome criado em Livres.".
- [x] Com 50 ambientes ativos, "Novo ambiente" das Configurações e os "Novo" do board ficam desativados, com a explicação.

## Onde
| Correção | Arquivo | Origem |
|---|---|---|
| Limite de ambientes | `apps/api/src/environments/environments.service.ts` | História 06 (dev-back) |
| Foco no primeiro projeto | `apps/web/src/pages/HomePage.tsx` | PR #18 (homologação) |
| Segunda equipe | `apps/api/src/team/team.service.ts` | PR #19 (revisão) |
| Anúncio do ambiente criado | `apps/web/src/features/board/BoardPage.tsx` | História 07 (designer) |

## Decisões do usuário (2026-12-01)
1. Ambientes arquivados **não contam** no limite de 50.
2. Com 50 ambientes, os botões "Novo" do board **também ficam travados** (diverge da recomendação do planejamento, que os mantinha ativos).
3. O foco vai ao título **sempre** que a tela "Nenhum projeto ainda" sair porque um projeto chegou.
4. Segunda equipe: corrigir o 500 do dono que já tem vínculo (409 "Esta conta já faz parte de uma equipe."); quem não é o dono continua recebendo 403.
5. O anúncio do board é **só para leitor de tela** e vale mesmo com o modal fechado durante o envio.

## Fora de escopo
Várias equipes por pessoa.

## Plano de implementação

Código conferido contra a `main` (`5096dcd`) e o desenho contra os commits de documentação desta branch (até `fad509b`), por leitura (nada foi executado). Sem migração, rota, dependência, `ErrorCode` ou componente novo. Nada de `pendencias.md` a mover (sem itens abertos). Sem ADR.

Desenho: `SCREENS.md` ("Limite de ambientes no board", "Anúncio do ambiente criado", "Painel Ambientes" e "Saída de Nenhum projeto ainda"), `COMPONENTS.md` ("EnvColumn") e os artboards `App-Board-Limite` e `App-Board-Limite-Recusa`.

### O que o código atual faz
| Correção | Situação | Por quê |
|---|---|---|
| Limite de ambientes | falta | `EnvironmentsService.create` não conta nada. Na tela, nem "Novo ambiente" nem os "Novo" do board são bloqueados. |
| Foco no primeiro projeto | falha existe | `HomePage.closeModal` só chama `focusTitleOn` se o projeto já existe no fechamento. Durante o envio ele não existe: o `<Navigate>` tira o botão "Criar projeto" e o foco se perde. |
| Segunda equipe | **resolvida em parte** | Com a equipe principal criada, o dono já recebe 409 "A equipe já foi criada." e nada muda. O 500 sobra só para o dono que tem vínculo numa equipe não principal, sem existir a principal: estado que hoje só os testes criam (`team.int-spec.ts` espera 500). Quem não é o `OWNER_EMAIL` recebe 403. |
| Anúncio do ambiente criado | falta | `BoardPage` não recebe o ambiente salvo e não tem linha para isso. |

### Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `packages/shared/src/settings.ts` | `ENVIRONMENT_LIMIT = 50` |
| `packages/shared/src/__tests__/settings.test.ts` | valor do limite |
| `apps/api/src/environments/environments.service.ts` | recusar a criação no limite, dentro da trava do projeto |
| `apps/api/test/environments.int-spec.ts` | limite, arquivados, disputa |
| `apps/api/src/team/team.service.ts` | 409 para quem já tem vínculo, antes de gravar qualquer coisa |
| `apps/api/test/team.int-spec.ts` | os dois casos que hoje esperam 500 passam a esperar 409 |
| `apps/web/src/features/settings/environmentLimit.ts` (novo) | `ENVIRONMENT_LIMIT_MESSAGE`, o único lugar do web com a frase |
| `apps/web/src/features/board/EnvColumn.tsx` | prop `newBlockedBy` e o "Novo" desativado |
| `apps/web/src/features/board/BoardPage.tsx` | calcular o limite, linha da frase e linha do anúncio |
| `apps/web/src/features/board/__tests__/BoardPage.test.tsx` | limite, anúncio e recusa pelo board |
| `apps/web/src/features/settings/EnvironmentsPanel.tsx` | bloquear "Novo ambiente" no limite |
| `apps/web/src/features/settings/__tests__/EnvironmentsPanel.test.tsx` | limite nas Configurações |
| `apps/web/src/pages/HomePage.tsx` | foco no título ao sair da tela vazia |
| `apps/web/src/pages/__tests__/HomePage.test.tsx` | foco nas saídas da tela vazia |
| `apps/web/src/features/settings/EnvironmentModal.tsx` | nova prop opcional `onSaved` |
| `apps/web/src/features/settings/useEnvironments.ts` | `done` passa a receber o ambiente salvo |
| `e2e/board.spec.ts` | limite e anúncio no navegador; ajustar os seletores da linha de situação |

### Contratos
`packages/shared/src/settings.ts`: `export const ENVIRONMENT_LIMIT = 50;`. Os schemas não mudam; `environmentListSchema` e `boardSchema` não ganham `.max` (um projeto que já passe de 50 precisa continuar listando).

| Rota | Situação | Resposta (sem `fields`) | Gravação |
|---|---|---|---|
| `POST /projects/:project/environments` | já há 50 ambientes ativos | 400 `VALIDATION` "Um projeto pode ter no máximo 50 ambientes." | nenhuma, nem evento |
| `POST /team` | equipe principal existe (como hoje) | 409 `CONFLICT` "A equipe já foi criada." | nenhuma |
| `POST /team` | sem equipe principal e a pessoa já tem vínculo (pelo e-mail verificado ou pela conta) | 409 `CONFLICT` "Esta conta já faz parte de uma equipe." | nenhuma |
| `POST /team` | não é o `OWNER_EMAIL` (como hoje) | 403 `FORBIDDEN` | nenhuma |

Front:
- `environmentLimit.ts`: ``export const ENVIRONMENT_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`;``, usada por Configurações e board.
- `EnvColumn`: `newBlockedBy?: string`, o id do elemento com a frase. Só tem efeito junto de `onNew`.
- `EnvironmentModal`: `onSaved?: (environment: Environment) => void`, chamado em todo sucesso, inclusive se o modal foi fechado durante o envio.
- `useSaveEnvironment(slug, done: (saved: Environment) => void)`.

> Na execução, os commits das tarefas 1A e 6 saíram juntos (`feat(web): travar o "Novo" no limite de 50 e anunciar o ambiente criado`), porque as duas mexem nos mesmos arquivos.

### Ordem
- Tarefa 0 feita. Tarefa 1 antes de todas as outras.
- Depois, back e front em paralelo:
  - **back:** 2 e 3, independentes entre si;
  - **front:** 1A, depois 4 (usa a frase criada na 1A) e 6 (mesmos arquivos da 1A, e testa o anúncio junto do limite). A 5 é independente.
- O front não espera a Tarefa 2: os testes de tela simulam a API e o e2e do limite grava direto no banco.
- Em paralelo é a escrita do código; testes e portões rodam um de cada vez (pouca memória e um banco de testes só).

### Tarefa 0 — Documentar as telas [designer] (feita)
- [x] `SCREENS.md`: limite no painel e no board, anúncio do ambiente criado e saída de "Nenhum projeto ainda".
- [x] `COMPONENTS.md`: "Novo" no limite e a linha da frase.
- [x] Artboards `App-Board-Limite` e `App-Board-Limite-Recusa`.
- [x] Spec §6: no máximo 50 ambientes ativos; os arquivados não contam.

### Tarefa 1 — Contrato do limite [back]
- [x] `settings.test` `um projeto aceita até 50 ambientes`: `ENVIRONMENT_LIMIT` é 50.
- [x] Commit `feat(shared): limite de ambientes por projeto`.

### Tarefa 1A — Limite no board [front]
Em `BoardPage`: `atLimit = data.environments.length >= ENVIRONMENT_LIMIT` (vale para a resposta em cache, mesmo com falha ao atualizar). No bloco com colunas, entre a `StatusLine` e o `BoardColumns` (fora da caixa que rola), um `<p id={useId()} role="status" className="flex items-start gap-2 text-[13.5px] text-fg-muted empty:-mt-5">` que existe sempre; só no limite tem filhos (`Info` 14 `aria-hidden`, `mt-[3px] shrink-0`, e a frase). Cada `EnvColumn` recebe `newBlockedBy={atLimit ? id : undefined}`.

Em `EnvColumn`, com `newBlockedBy`: o mesmo `<button>` (não trocar de elemento, para não perder o foco) leva `aria-disabled="true"`, nunca `disabled`, e `aria-describedby`; o clique é ignorado (cobre Enter e Espaço); texto "Novo · limite de 50", com o sufixo em `text-[12.5px] font-normal` e o número de `ENVIRONMENT_LIMIT`; borda tracejada `line`, `cursor-not-allowed`, sem hover e sem opacidade. Só no limite o `aria-label` passa a "Novo · limite de 50 ambientes (coluna :título)".

Nos testes, um auxiliar gera N ambientes a partir de `BOARD_VEGA` (ids, slugs e nomes distintos). A linha da frase é o irmão anterior da caixa das colunas. Com 50 cards, preferir consultas restritas.

- [x] `BoardPage.test` `com %s ambientes, os quatro "Novo" ficam desativados e descritos pela frase` (50 e 51): `aria-disabled`, sem `disabled`, nome acessível "Novo · limite de 50 ambientes (coluna :título)" (ajuste da implementação: o axe exige o texto visível no nome), texto "Novo · limite de 50", descrição acessível com a frase.
- [x] `BoardPage.test` `no limite, a frase aparece uma vez, numa linha role="status" fora das colunas`.
- [x] `BoardPage.test` `"Novo" desativado ignora clique, Enter e Espaço`: nenhum diálogo e o foco fica no botão.
- [x] `BoardPage.test` `com 49, os "Novo" ficam ativos e a linha do limite existe vazia`: sem `aria-disabled` nem `aria-describedby`; clicar abre o modal.
- [x] `BoardPage.test` `limite que chega com o modal aberto mantém o digitado; a recusa vai à faixa`: 49, abrir, digitar, o board passa a 50 (aba focada); o modal continua com o digitado e "Criar ambiente" ativo; `POST` responde o 400 da tabela; faixa "Não foi possível criar o ambiente" com a frase; Esc devolve o foco ao "Novo" que abriu, já desativado.
- [x] `BoardPage.test` `voltar a 49 libera os "Novo" sem mover o foco`: foco num "Novo" desativado; após a atualização, mesmo elemento focado e ativo, linha vazia.
- [x] `e2e/board.spec.ts`: a linha do limite faz o `getByRole('main').getByRole('status')` achar duas linhas. Nas duas asserções ("Board atualizado." e vazio), restringir à linha ao lado de "Atualizar o board" (`locator('..')` do botão).
- [x] `e2e/board.spec.ts` `no limite de 50, os "Novo" ficam desativados, sem violações do axe e com a frase visível em 375px`: 50 ambientes por um `seedProject`; um botão `aria-disabled`; `expectAccessibleScreen`; em 375px a frase está inteira na janela.
- [x] Commit `feat(web): travar o "Novo" do board no limite de 50 ambientes`.

### Tarefa 2 — Limite na API [back]
Mesmo padrão de `ProjectServicesService.create`: dentro de `write` (projeto travado), conferir o limite **antes** do nome e lançar `AppError('VALIDATION', ...)` sem `fields`. Contar só `archivedAt: null`: a consulta `active`, que já busca os slugs, sobe para antes de `assertNameFree` e serve às duas coisas. Editar e arquivar não conferem o limite.

`environments.int-spec`, `describe('limite')`, com um `fill(count)` por `createMany` (nomes e slugs distintos):
- [x] `o 51º ambiente responde 400 e não grava`: com 49, criar → 201; o seguinte → 400 com o corpo da tabela; 50 linhas e 1 evento.
- [x] `ambientes arquivados não contam`: 50 ativos, arquivar um → criar responde 201.
- [x] `no limite, um nome repetido recebe a recusa do limite`: 400, não 409.
- [x] `o limite é por projeto`: outro projeto com 50 não impede.
- [x] `no limite, editar e arquivar continuam funcionando`: 200 nos dois.
- [x] `com duas criações simultâneas no 50º lugar, só uma entra`: `raceUnderProjectLock`; `[201, 400]`; 50 ativos e 1 evento.
- [x] Commit `fix(api): limitar a 50 ambientes por projeto`.

### Tarefa 3 — Segunda equipe [back]
Na transação de `TeamService.create`, **antes** de `saveUser`: ler o vínculo com `user: { OR: [{ email }, { supabaseId }] }` (o mesmo critério do `acceptInvite`), depois conferir `mainTeamExists` (que continua com a prioridade) e só então, havendo vínculo, lançar o 409. A leitura do vínculo vem primeiro porque, em `READ COMMITTED`, cada consulta enxerga o que acabou de ser gravado: na ordem inversa, quem perde a disputa entre duas criações podia ouvir "já faz parte de uma equipe" (corrigido na implementação). Sem filtro por equipe de propósito (comentar). O tratamento do `P2002` não muda: na disputa entre duas criações, o índice da equipe principal já leva a "A equipe já foi criada.". A conferência de dono continua primeiro.

- [x] `team.int-spec` `quem já é membro de outra equipe, achado %s, não muda nada`: os dois casos passam a esperar 409, corpo exato sem `fields`, linhas iguais.
- [x] `team.int-spec` `com e-mail e conta separados e o vínculo na linha %s, não muda nada`: idem.
- [x] `team.int-spec` `quem perde a disputa no meio das conferências ouve que a equipe já foi criada`: a vencedora grava logo depois de `mainTeamExists`; 409 "A equipe já foi criada.".
- [x] `team.int-spec` `depois do 409, a conta continua na própria equipe` (caso "pela conta"): `GET /me` → `member`, com a mesma equipe e o mesmo papel.
- [x] Ajustar o comentário desses testes (a recusa agora é do código; o índice único de `memberships` fica como garantia).
- [x] Sem mudar: `unicidade sem equipe principal não vira "já foi criada"` continua 500.
- [x] Commit `fix(api): responder 409 a quem já é membro e tenta criar equipe`.

Sem mudança no web: `CreateTeamPage` já mostra a mensagem do 409 e consulta o `/me` de novo, que leva o membro à própria equipe (coberto em `CreateTeamPage.test.tsx`).

### Tarefa 4 — Limite nas Configurações [front]
Em `EnvironmentsPanel`, o mesmo `AddButton blocked` do `ServicesPanel`, com `data.length >= ENVIRONMENT_LIMIT` (a lista já traz só os ativos) e `ENVIRONMENT_LIMIT_MESSAGE`. `EnvironmentModal` não precisa de código para a recusa: erro sem `fields` já vira faixa.

- [x] `EnvironmentsPanel.test` `com 50 ambientes, "Novo ambiente" fica desativado e explica por quê`: `aria-disabled`, descrição acessível com a mensagem, clique não abre modal.
- [x] `EnvironmentsPanel.test` `arquivar um ambiente libera "Novo ambiente"`: de 50 para 49, o botão perde `aria-disabled` e a explicação some.
- [x] `EnvironmentsPanel.test` `recusa do limite aparece na faixa do modal`: API responde o 400 da tabela; faixa "Não foi possível criar o ambiente" com a mensagem, digitado mantido (deve nascer verde; fica como proteção).
- [x] Commit `feat(web): bloquear "Novo ambiente" no limite de 50`.

### Tarefa 5 — Foco no primeiro projeto [front]
`HomePage` passa a lembrar (ref) que mostrou a tela vazia. Ao trocá-la pelo `<Navigate>`, registra `focusTitleOn(destination)` num `useLayoutEffect` (nunca no corpo do desenho; ele roda antes do efeito em que o `<Navigate>` navega). Os hooks ficam antes do `return null` inicial. A regra substitui a chamada em `closeModal`. Abrir `/` já com projetos não mexe no foco. `ProjectCreateModal`, `SideNav` e `titleFocus` não mudam: com o modal do menu aberto, o próprio diálogo segura o foco quando a página de trás pede o título.

- [x] `HomePage.test` `equipe sem projeto: %s durante o envio leva ao projeto criado, com o foco no título` (`Escape`, `Cancelar`, `Fechar`): `POST /projects` segurado; fechar; o foco volta a "Criar projeto"; liberar; caminho `/p/lyra`, sem diálogo, `h1` "Board" focado depois da folga do modal.
- [x] `HomePage.test` `aberto pelo menu lateral e fechado durante o envio, o foco também vai ao título`: antes de liberar, o foco está no "Novo projeto" do menu.
- [x] `HomePage.test` `projeto que chega com a tela vazia aberta leva o foco ao título` (sem modal; criado por outra pessoa).
- [x] `HomePage.test` `vai ao projeto padrão`: acrescentar que o `h1` não recebe o foco.
- [x] `HomePage.test` `o modal aberto pelo menu lateral também fica, com o digitado`: acrescentar que, com o board já montado atrás e passada a folga, o diálogo e o foco no campo continuam. O fim do teste (Esc devolve o foco ao botão do menu, sem pular para o título) não muda.
- [x] Continua verde sem alteração: `%s fecha então e leva ao projeto, com o foco no título`.
- [x] Commit `fix(web): levar o foco ao título do primeiro projeto`.

### Tarefa 6 — Anúncio no board [front]
Em `BoardPage`, um `<p role="status" className="sr-only">` que existe sempre, vazio, **fora** dos estados do board (o board pode virar vazio com o modal aberto) e fora da caixa que observa o foco. `onSaved` grava o nome devolvido pela API; o `onNew` das colunas limpa e abre o modal (o botão desativado não chega a chamá-lo). Texto: `<EnvName name={nome} size="inline" />` seguido de " criado em Livres.". No `EnvironmentModal`, chamar `onSaved` antes de `close.succeed`, que não faz nada se o modal foi fechado. O foco continua voltando ao "Novo". As Configurações não passam `onSaved`.

Troca de projeto: nada a limpar no código. `ProjectScope` recria a página (`key={project.id}`), e a resposta atrasada do projeto anterior só alcança o estado da página já desmontada.

O `main` passa a ter até três `role="status"` (atualização, limite e anúncio). Nos testes, a linha do anúncio é a de classe `sr-only`; com o diálogo aberto, a consulta precisa de `hidden: true`. `liveLine()` já é restrito ao botão de atualizar.

- [x] `BoardPage.test` `a linha do anúncio existe vazia %s` (carregando, falha sem dados, vazio, com colunas).
- [x] `BoardPage.test` `o ambiente criado aparece no board...`: acrescentar que a linha diz "Vega criado em Livres.", criando pelo "Novo" de "Em uso".
- [x] `BoardPage.test` `o anúncio usa o nome como a API o devolveu`: digitar `  Lyra QA ` → "Lyra QA criado em Livres.".
- [x] `BoardPage.test` `abrir "Novo" de novo limpa o anúncio`.
- [x] `BoardPage.test` `fechar durante o envio ainda anuncia o ambiente criado`.
- [x] `BoardPage.test` `a recusa do limite aparece no modal e nada é anunciado`: board simulado com **menos de 50** (tela desatualizada); 400 da tabela; faixa no diálogo; linha do anúncio vazia; os "Novo" continuam ativos.
- [x] `BoardPage.test` `criar o 50º anuncia, trava os "Novo" e mantém o foco`: 49; abrir um "Novo"; o board passa a responder 50, segurado; enviar; a linha anuncia com a frase do limite ainda vazia; liberar; a frase aparece, o mesmo botão fica `aria-disabled` e focado; clicar nele não abre modal nem apaga o anúncio.
- [x] `BoardPage.test` `trocar de projeto não leva o anúncio, nem o de uma resposta atrasada` (nasce verde; fica como proteção): com Atlas e Hydra, anúncio visível some ao trocar; `POST` segurado, modal fechado, trocar e liberar → linha vazia no outro projeto.
- [x] `e2e/board.spec.ts` `criar o 50º pelo "Novo" anuncia o ambiente em Livres e trava os botões`: 49 por `seedProject`; criar pelo "Novo" de outra coluna; a linha `sr-only` tem o texto, o card aparece em "Livres", a frase aparece e o foco fica no "Novo", agora `aria-disabled`.
- [x] Commit `fix(web): anunciar o ambiente criado pelo board`.

### Limites conhecidos
- Projeto que hoje tenha mais de 50 ambientes ativos continua como está; só a criação é recusada.
- Como nos serviços, a recusa do limite (400) não recarrega a lista nem o board: com a tela desatualizada, os botões seguem ativos até a próxima atualização (no board, até 30 s com a aba visível).
- Com outro diálogo aberto quando a resposta da criação chega (modal reaberto ou drawer), o anúncio pode não ser ouvido.
- Se uma atualização automática trouxer o 50º antes de a resposta da criação chegar, a frase do limite é anunciada antes do ambiente criado.
