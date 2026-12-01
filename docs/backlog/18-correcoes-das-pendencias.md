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

Conferido contra a `main` (`5096dcd`), por leitura do código e dos testes (nada foi executado). Sem migração, rota, dependência, `ErrorCode` ou componente novo. Nada de `pendencias.md` a mover (sem itens abertos). Sem ADR.

**O plano abaixo segue as recomendações de "Para o usuário decidir". Se uma resposta for outra, ajustar a tarefa indicada antes de implementar.**

### O que o código atual faz
| Correção | Situação | Por quê |
|---|---|---|
| Limite de ambientes | falta | `EnvironmentsService.create` não conta nada. Na tela, "Novo ambiente" nunca é bloqueado. |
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
| `apps/web/src/features/settings/EnvironmentsPanel.tsx` | bloquear "Novo ambiente" no limite |
| `apps/web/src/features/settings/__tests__/EnvironmentsPanel.test.tsx` | limite na tela |
| `apps/web/src/pages/HomePage.tsx` | foco no título ao sair da tela vazia |
| `apps/web/src/pages/__tests__/HomePage.test.tsx` | fechar durante o envio |
| `apps/web/src/features/settings/EnvironmentModal.tsx` | nova prop opcional `onSaved` |
| `apps/web/src/features/settings/useEnvironments.ts` | `done` passa a receber o ambiente salvo |
| `apps/web/src/features/board/BoardPage.tsx` | linha de anúncio |
| `apps/web/src/features/board/__tests__/BoardPage.test.tsx` | anúncio e recusa do limite pelo board |
| `e2e/board.spec.ts` | anúncio no navegador; ajustar os seletores da linha de situação |
| `docs/design/docs/SCREENS.md` | textos e foco das três mudanças de tela |
| `docs/superpowers/specs/2026-11-25-env-fase1-design.md` | §6: dizer o que conta no limite (só com a aprovação) |

### Contratos
`packages/shared/src/settings.ts`: `export const ENVIRONMENT_LIMIT = 50;`. Os schemas não mudam; `environmentListSchema` não ganha `.max` (um projeto que já passe de 50 precisa continuar listando).

| Rota | Situação | Resposta (sem `fields`) | Gravação |
|---|---|---|---|
| `POST /projects/:project/environments` | já há 50 ambientes ativos | 400 `VALIDATION` "Um projeto pode ter no máximo 50 ambientes." | nenhuma, nem evento |
| `POST /team` | equipe principal existe (como hoje) | 409 `CONFLICT` "A equipe já foi criada." | nenhuma |
| `POST /team` | sem equipe principal e a pessoa já tem vínculo (pelo e-mail verificado ou pela conta) | 409 `CONFLICT` "Esta conta já faz parte de uma equipe." | nenhuma |
| `POST /team` | não é o `OWNER_EMAIL` (como hoje) | 403 `FORBIDDEN` | nenhuma |

Front:
- `EnvironmentModal`: `onSaved?: (environment: Environment) => void`, chamado em todo sucesso, inclusive se o modal foi fechado durante o envio.
- `useSaveEnvironment(slug, done: (saved: Environment) => void)`.

### Ordem
Tarefa 0 e Tarefa 1 primeiro. Depois, back (2 e 3) e front (4 a 6) podem correr em paralelo. As tarefas 4 e 6 usam a constante da Tarefa 1.

### Tarefa 0 — Documentar as telas [designer]
Sem artboard novo: só componentes e textos no padrão atual.
- [ ] `SCREENS.md`, "Painel Ambientes": limite de 50, com a redação do limite de serviços ("Um projeto pode ter no máximo 50 ambientes."; o "Novo" do board continua ativo e a recusa aparece na faixa do modal).
- [ ] `SCREENS.md`, "Criar, renomear e arquivar": ao sair da tela "Nenhum projeto ainda" porque chegou um projeto, o foco vai ao `h1`, inclusive com o modal fechado durante o envio.
- [ ] `SCREENS.md`, "Board e drawer": linha `role="status"` só para leitor de tela, ":nome criado em Livres." (nome como digitado); some ao abrir "Novo".
- [ ] Spec §6: "Um projeto tem no máximo 50 ambientes ativos; os arquivados não contam".
- [ ] Commit `docs: registrar o limite de ambientes, o anúncio do board e o foco do primeiro projeto`.

### Tarefa 1 — Contrato do limite [back]
- [ ] `settings.test` `um projeto aceita até 50 ambientes`: `ENVIRONMENT_LIMIT` é 50.
- [ ] Commit `feat(shared): limite de ambientes por projeto`.

### Tarefa 2 — Limite na API [back]
Mesmo padrão de `ProjectServicesService.create`: dentro de `write` (projeto travado), conferir o limite **antes** do nome e lançar `AppError('VALIDATION', ...)` sem `fields`. Contar só `archivedAt: null`: a consulta `active`, que já busca os slugs, sobe para antes de `assertNameFree` e serve às duas coisas. Editar e arquivar não conferem o limite.

`environments.int-spec`, `describe('limite')`, com um `fill(count)` por `createMany` (nomes e slugs distintos):
- [ ] `o 51º ambiente responde 400 e não grava`: com 49, criar → 201; o seguinte → 400 com o corpo da tabela; 50 linhas e 1 evento.
- [ ] `ambientes arquivados não contam`: 50 ativos, arquivar um → criar responde 201.
- [ ] `o limite é por projeto`: outro projeto com 50 não impede.
- [ ] `no limite, editar e arquivar continuam funcionando`: 200 nos dois.
- [ ] `com duas criações simultâneas no 50º lugar, só uma entra`: `raceUnderProjectLock`; `[201, 400]`; 50 ativos e 1 evento.
- [ ] Commit `fix(api): limitar a 50 ambientes por projeto`.

### Tarefa 3 — Segunda equipe [back]
Na transação de `TeamService.create`, depois de `mainTeamExists` e **antes** de `saveUser`: se houver vínculo com `user: { OR: [{ email }, { supabaseId }] }` (o mesmo critério do `acceptInvite`), lançar o 409. Sem filtro por equipe de propósito (comentar). O tratamento do `P2002` não muda: na disputa entre duas criações, o índice da equipe principal já leva a "A equipe já foi criada.". A conferência de dono continua primeiro.

- [ ] `team.int-spec` `quem já é membro de outra equipe, achado %s, não muda nada`: os dois casos passam a esperar 409, corpo exato sem `fields`, linhas iguais.
- [ ] `team.int-spec` `com e-mail e conta separados e o vínculo na linha %s, não muda nada`: idem.
- [ ] `team.int-spec` `depois do 409, a conta continua na própria equipe` (caso "pela conta"): `GET /me` → `member`, com a mesma equipe e o mesmo papel.
- [ ] Ajustar o comentário desses testes (a recusa agora é do código; o índice único de `memberships` fica como garantia).
- [ ] Sem mudar: `unicidade sem equipe principal não vira "já foi criada"` continua 500.
- [ ] Commit `fix(api): responder 409 a quem já é membro e tenta criar equipe`.

Sem mudança no web: `CreateTeamPage` já mostra a mensagem do 409 e consulta o `/me` de novo, que leva o membro à própria equipe (coberto em `CreateTeamPage.test.tsx`).

### Tarefa 4 — Limite na tela [front]
Em `EnvironmentsPanel`, o mesmo `AddButton blocked` do `ServicesPanel`, com `data.length >= ENVIRONMENT_LIMIT` (a lista já traz só os ativos). `EnvironmentModal` não precisa de código para a recusa: erro sem `fields` já vira faixa.

- [ ] `EnvironmentsPanel.test` `com 50 ambientes, "Novo ambiente" fica desativado e explica por quê`: `aria-disabled`, descrição acessível com a mensagem, clique não abre modal.
- [ ] `EnvironmentsPanel.test` `arquivar um ambiente libera "Novo ambiente"`: de 50 para 49, o botão perde `aria-disabled` e a explicação some.
- [ ] `EnvironmentsPanel.test` `recusa do limite aparece na faixa do modal`: API responde o 400 da tabela; faixa "Não foi possível criar o ambiente" com a mensagem, digitado mantido (deve nascer verde; fica como proteção).
- [ ] Commit `feat(web): bloquear "Novo ambiente" no limite de 50`.

### Tarefa 5 — Foco no primeiro projeto [front]
`HomePage` passa a lembrar que mostrou a tela vazia. Ao trocá-la pelo `<Navigate>`, registra `focusTitleOn(destination)` antes de a navegação valer (efeito, não no corpo do desenho). A regra substitui a chamada de `closeModal`. Abrir `/` já com projetos não mexe no foco. `ProjectCreateModal` não muda.

- [ ] `HomePage.test` `equipe sem projeto: %s durante o envio leva ao projeto criado, com o foco no título` (`Escape`, `Cancelar`, `Fechar`): `POST /projects` segurado; fechar; o foco volta a "Criar projeto"; liberar; caminho `/p/lyra`, sem diálogo, `h1` "Board" focado depois da folga do modal.
- [ ] `HomePage.test` `aberto pelo menu lateral e fechado durante o envio, o foco também vai ao título`.
- [ ] `HomePage.test` `projeto que chega com a tela vazia aberta leva o foco ao título`.
- [ ] `HomePage.test` `vai ao projeto padrão`: acrescentar que o `h1` não recebe o foco.
- [ ] Continuam verdes sem alteração: `%s fecha então e leva ao projeto, com o foco no título` e `o modal aberto pelo menu lateral também fica, com o digitado` (a página de trás pede o foco com o diálogo aberto; o diálogo precisa mantê-lo).
- [ ] Commit `fix(web): levar o foco ao título do primeiro projeto`.

### Tarefa 6 — Anúncio no board [front]
Em `BoardPage`, um `<p role="status" className="sr-only">` que existe sempre, vazio, **fora** dos estados do board (o board pode virar vazio com o modal aberto) e fora da caixa que observa o foco. `onSaved` grava o nome devolvido pela API; abrir qualquer "Novo" limpa. Texto: `<EnvName name={nome} size="inline" />` seguido de " criado em Livres.". O foco continua voltando ao "Novo". As Configurações não passam `onSaved`.

- [ ] `BoardPage.test` `a linha do anúncio existe vazia antes de criar`.
- [ ] `BoardPage.test` `o ambiente criado aparece no board...`: acrescentar que a linha diz "Vega criado em Livres.", criando pelo "Novo" de "Em uso".
- [ ] `BoardPage.test` `o anúncio usa o nome como a API o devolveu`: digitar `  Lyra QA ` → "Lyra QA criado em Livres.".
- [ ] `BoardPage.test` `abrir "Novo" de novo limpa o anúncio`.
- [ ] `BoardPage.test` `fechar durante o envio ainda anuncia o ambiente criado`.
- [ ] `BoardPage.test` `no limite, a recusa aparece no modal e nada é anunciado`: 400 da tabela; faixa no diálogo; linha vazia.
- [ ] `e2e/board.spec.ts`: as duas asserções com `getByRole('main').getByRole('status')` passam a achar duas linhas; restringir à linha ao lado de "Atualizar o board".
- [ ] `e2e/board.spec.ts` `criar pelo "Novo" anuncia o ambiente em Livres`: criar pelo "Novo" de outra coluna; a linha tem o texto, o card aparece em "Livres" e o foco fica no "Novo".
- [ ] Commit `fix(web): anunciar o ambiente criado pelo board`.

### Para o usuário decidir
1. **Arquivados contam no limite de 50?** Recomendado: não. Não há como desarquivar, o nome fica livre ao arquivar e a tela só conhece os ativos; contando, um projeto antigo travaria para sempre. Custo: o total guardado no banco não tem teto. Se contarem: muda a Tarefa 2, e a API precisaria informar o total para a Tarefa 4.
2. **Com 50 ambientes, o que os botões fazem?** Recomendado: "Novo ambiente" das Configurações desativado com a explicação, como em serviços; os "Novo" do board continuam ativos e o erro aparece ao enviar. Alternativa: desativar também no board (pede desenho).
3. **Foco no título em quais casos?** Recomendado: sempre que a tela "Nenhum projeto ainda" sair porque chegou um projeto, o que inclui o modal aberto pelo menu e o projeto criado por outra pessoa. Alternativa: só quando a própria pessoa fecha durante o envio.
4. **Segunda equipe:** (a) corrigir mesmo o 500 restando num estado que o app hoje não produz (recomendado, é pequeno) ou dar o critério como atendido; (b) mensagem "Esta conta já faz parte de uma equipe."; (c) o critério diz "quem já é membro recebe 409", mas quem não é o dono recebe 403: recomendado manter, para não revelar que a equipe existe.
5. **Anúncio no board:** recomendado só para leitor de tela (o card novo já aparece em "Livres") e anunciar mesmo com o modal fechado durante o envio. Alternativa: frase visível, que pede desenho.

### Limites conhecidos
- Projeto que hoje tenha mais de 50 ambientes ativos continua como está; só a criação é recusada.
- Como nos serviços, a recusa do limite não recarrega a lista: com a tela desatualizada, o botão segue ativo até a próxima atualização.
