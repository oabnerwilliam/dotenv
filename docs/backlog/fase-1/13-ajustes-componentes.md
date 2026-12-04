# 13 — Ajustes nos componentes

**Estado:** concluída · **Depende de:** 04 · **Origem:** sugestões das revisões (PRs #5, #9, #10 e #11)

Como pessoa usuária, quero que textos longos, o teclado e cliques repetidos não atrapalhem o uso, antes de as próximas telas reutilizarem os mesmos componentes.

## Critérios de aceite
- [x] Texto longo sem espaços não cria rolagem horizontal em 375px em `Banner`, `Field` (rótulo, dica e erro), `Switch`, `ChipRadioGroup` e título do `Modal`.
- [x] O ponto do `EnvName inline` mantém o tamanho quando o nome quebra linha.
- [x] Passar o mouse sobre o chip marcado mantém o destaque de marcado.
- [x] Com o seletor de projeto focado e fechado, digitar uma letra não troca de projeto; Enter, espaço e setas continuam abrindo a lista.
- [x] "Tentar de novo" da falha de conta e o botão de "Criar equipe" não perdem o foco durante o envio.
- [x] Duas ativações seguidas numa confirmação (arquivar projeto, cancelar convite, remover, mudar papel) enviam um pedido só.
- [x] Ao remover o próprio acesso, a pessoa vai a "sem permissão" mesmo que a nova consulta da conta falhe: não fica presa no modal nem vê ações que não funcionam.
- [x] O que for digitado no campo E-mail durante o envio do convite continua lá no sucesso; o foco e a confirmação continuam como hoje.

## Fora de escopo
Props novas sem uso (`hint`, `className` e `error` nos demais controles), lista longa ou vazia no `Select`, Enter duplo fechando o modal.

## Plano de implementação

Conferido contra `d96674d` e as versões instaladas (`@radix-ui/react-select` 2.4.1, `@radix-ui/primitive` 1.2.0, Tailwind 4.3.5, react-hook-form 7.92.0). Tudo é `[front]`: não há etapa de back, rota, schema ou erro novo, e `packages/shared` não muda. Testes unitários em `__tests__/` dentro da pasta do arquivo testado.

### Arquivos

| Arquivo (em `apps/web/src/`, salvo indicação) | O que muda |
|---|---|
| `components/ui/{Banner,fieldParts,Switch,ChipRadioGroup,Modal}.tsx` | quebra de texto longo; hover do chip |
| `components/ui/Field.tsx` | quebra da dica (rótulo e erro vêm de `fieldParts`) |
| `components/env/EnvName.tsx` | ponto do `inline` não encolhe |
| `pages/dev/Vitrine.tsx` | seção com textos longos |
| `components/ui/Select.tsx` | `compact` ignora digitação com a lista fechada |
| `app/layout/SessionError.tsx` | usa `RetryButton` |
| `pages/CreateTeamPage.tsx` | `aria-disabled` e trava de envio |
| `features/members/{ConfirmModal,CancelInviteModal,ChangeRoleModal,RemoveMemberModal}.tsx`, `features/projects/ProjectArchiveModal.tsx` | trava de envio nas confirmações |
| `features/members/useMemberMutations.ts` | saída própria grava o novo `/me` no cache |
| `features/members/InviteForm.tsx` | sucesso preserva o que foi digitado depois do envio |
| `e2e/vitrine.spec.ts`, `e2e/auth.spec.ts`, `e2e/members.spec.ts`, `e2e/support/retry.ts` (novo) | testes no navegador |
| `docs/design/docs/{COMPONENTS,SCREENS}.md` | registrar o comportamento novo |

### Tarefa 1 — Texto longo e aparência [front]

O jsdom não calcula layout: o que depende de tamanho ou de CSS é testado no navegador.

- [x] Vitrine: nova seção "Textos longos", **no fim da página** (o teste de Tab depende da ordem atual). Um `div role="group"` por componente, em coluna (`flex min-w-0 flex-col gap-2`), com `aria-label` "Texto longo: Banner", "…: Field", "…: Switch", "…: Chips", "…: EnvName". Texto: `'W'.repeat(60)` (letra larga, estoura os 375px mesmo na dica de 12,5px). `Banner` com título e detalhe longos; `Field` com rótulo, dica e erro; `Switch` com rótulo; `ChipRadioGroup` com rótulo e uma opção longa; `EnvName size="inline" status="uso"`.
- [x] Vitrine: um modal à parte, aberto pelo botão "Abrir textos longos", com título longo e, no corpo, um `Field` e um `Banner` longos. Não mudar o modal de reserva. Os nomes novos não podem conter "Abrir modal", "Descrição" nem "Nome do ambiente" (as buscas atuais casam por trecho).
- [x] e2e em `vitrine.spec.ts`, vermelhos primeiro:
  - `em 375px, texto longo não cria rolagem horizontal`: cada grupo tem `scrollWidth <= clientWidth` e a página passa em `expectNoHorizontalScroll`.
  - `em 375px, o modal com textos longos não rola na horizontal`: o mesmo no título (`heading`) e no corpo (pai da faixa). A medida do documento **não serve** aqui: o modal é `fixed` e o corpo tem rolagem própria, então o estouro não chega ao `documentElement`.
  - `o ponto do EnvName inline mantém 7px quando o nome quebra`: largura e altura do `[aria-hidden]` do grupo, em 375px.
  - `o mouse não apaga o destaque do chip marcado`: no grupo "Prazo" (`exact`), o fundo do chip marcado é igual com e sem o mouse; o de um chip desmarcado muda (o hover continua existindo).
- [x] Implementar:
  - `fieldParts.tsx`: `wrap-anywhere` em `LABEL_CLASS` (vale para `Field`, `Select` e chips) e em `FieldError`.
  - `Field.tsx`: `wrap-anywhere` na dica.
  - `Banner.tsx`: `wrap-anywhere` na coluna de título e detalhe (que já tem `min-w-0`).
  - `Switch.tsx`: `wrap-anywhere` no rótulo (que já tem `min-w-0`).
  - `Modal.tsx`: `wrap-anywhere` no `Dialog.Title` (que já tem `min-w-0`).
  - `ChipRadioGroup.tsx`: `h-11` vira `min-h-11 py-1.5`, com `wrap-anywhere`; o hover passa a `data-[state=unchecked]:enabled:hover:bg-surface-hover-2` (o Radix põe `data-state` `checked` ou `unchecked` no item; hoje o seletor do hover é mais específico que o do marcado e vence).
  - `EnvName.tsx`: `shrink-0` no ponto.
- [x] `COMPONENTS.md`, chips: altura mínima 44, texto longo quebra.
- [x] Commit `fix(web): texto longo e estados nos componentes`.

### Tarefa 2 — Seletor de projeto [front]

O Radix troca o valor por digitação mesmo com a lista fechada. Na nav isso navega sem a pessoa pedir (WCAG 3.2.2). Conferido na versão instalada: o gatilho compõe o nosso `onKeyDown` com o dele por `composeEventHandlers`, que **pula o tratamento do Radix inteiro** se o evento chegar com `defaultPrevented`. Por isso o `preventDefault` não pode alcançar as teclas que abrem (`' '`, `Enter`, `ArrowUp`, `ArrowDown`).

- [x] Testes em `Select.test.tsx`:
  - (vermelho) `no seletor compacto, digitar uma letra com a lista fechada não troca o valor`: foco por Tab, digitar `m`; `onValueChange` não é chamado e a lista não abre.
  - `no seletor compacto, %s abre a lista` (`it.each` com Enter, espaço, seta para baixo e seta para cima).
  - `no seletor de formulário, digitar uma letra continua escolhendo` (guarda: o `Select` de formulário não muda).
- [x] No gatilho `compact`, `onKeyDown` chama `preventDefault` quando `event.key.length === 1`, a tecla não é espaço e não há Ctrl, Alt nem Meta. A digitação com a lista aberta continua como está.
- [x] Commit `fix(web): letra não troca de projeto`.

### Tarefa 3 — Foco e envio repetido [front]

`isPending` chega à tela um instante depois (o React Query avisa em lote), então dois cliques no mesmo instante enviam duas vezes. A trava é um `useRef`, que muda na hora. Nos testes, usar dois `fireEvent.click` seguidos: com `user.click` o botão já pode estar desativado no segundo e o teste não ficaria vermelho.

- [x] Testes (vermelho primeiro):
  - `RequireMember.test.tsx`, ajustar o teste da falha do `/me`: durante a nova tentativa o botão tem `aria-disabled="true"`, não tem `disabled`, segue focado, e Enter de novo não faz outra consulta. Trocar o `toBeDisabled` atual (no jest-dom ele não considera `aria-disabled`).
  - `CreateTeamPage.test.tsx`, ajustar o teste do envio: mesmas asserções em "Criar equipe"; `dois envios seguidos criam a equipe uma vez`; no teste de falha de rede, `aria-disabled="false"` e o novo envio funciona.
  - `MemberActions.test.tsx`: `dois cliques seguidos em %s enviam um pedido só` (cancelar convite, remover, remover a si mesmo, mudar papel) e `depois de uma falha, confirmar de novo envia outro pedido`.
  - `ProjectArchiveModal.test.tsx`: os mesmos dois.
- [x] e2e (o jsdom não tira o foco de botão desativado):
  - Mover `controlReads` e `retryTwice` de `members.spec.ts` para `e2e/support/retry.ts`, sem mudar o corpo.
  - `auth.spec.ts`, `"Tentar de novo" da conta não perde o foco`: `controlReads` em `http://localhost:3333/me` e `retryTwice`.
  - `auth.spec.ts`, `criar equipe não perde o foco nem envia duas vezes`: segurar o `POST /team`; Enter no botão focado; ele segue focado e desativado; Enter, clique forçado e Enter num campo não enviam de novo; ao liberar, chega a `/p/atlas` com um `POST` só.
- [x] `SessionError` passa a usar `RetryButton`.
- [x] `CreateTeamPage`: o botão troca `disabled` por `aria-disabled`. Como o botão continua enviando o formulário, o `onSubmit` chama `event.preventDefault()` **antes** de olhar a trava, e olha a trava de novo dentro do `handleSubmit` (a validação é assíncrona), como o `InviteForm`. Diferença: liberar só no erro (`onError` do `useMutation`); no sucesso a tela fica travada até o guard redirecionar.
- [x] Confirmações: no `ConfirmModal`, `action.run` passa a receber `{ onSettled }`; o modal guarda a trava, ignora o clique com ela ligada e a libera em `onSettled`. Cada modal repassa as opções ao `mutate` (`mutate(undefined, options)` ou `mutate(role, options)`). `ProjectArchiveModal` faz o mesmo com a própria trava. O `disabled` atual continua.
- [x] `SCREENS.md`: "Criar equipe" e o "Tentar de novo" da sessão desativam só por `aria-disabled` (hoje a lista cita "Convidar" e "Tentar de novo" na seção de membros). `COMPONENTS.md` > Button, "Em envio": registrar a exceção.
- [x] Commit `fix(web): foco e envio repetido`.

### Tarefa 4 — Saída própria sem depender do `/me` [front]

Hoje o sucesso só pede o `/me` de novo. Se ele falhar, o guard mantém os dados antigos (de propósito, para falhas em segundo plano): a casca continua na tela e o modal fica em "Removendo seu acesso…". O `DELETE` que deu certo já diz o novo estado, então ele é gravado no cache, como `useChangeRole` e "Criar equipe" já fazem. O guard leva à tela "sem permissão", que já existe.

- [x] Teste em `MemberActions.test.tsx` (vermelho primeiro), `remover a si mesmo leva a "sem permissão" mesmo se o /me falhar`: o `DELETE` dá certo e o `/me` passa a responder 500; o endereço é `/sem-permissao`, o `h1` está focado, o e-mail aparece, não há diálogo nem botões de ação.
- [x] Em `useRemoveMember`, no ramo `self`, nesta ordem: `focusTitleOn('/sem-permissao')`; `cancelQueries` do `/me` (uma consulta em andamento traria o estado antigo); `setQueryData<Me>` com `{ state: 'not_invited', email: removed.email }`; `invalidateQueries` do `/me`, que continua sendo a palavra final quando responder. Atualizar o comentário do hook.
- [x] Commit `fix(web): saída própria não depende do /me`.

### Tarefa 5 — E-mail digitado durante o envio [front]

- [x] Teste em `InviteForm.test.tsx` (vermelho primeiro), `o que foi digitado durante o envio fica depois do sucesso`: segurar o `POST`; enviar `fabio@acme.example`; trocar o campo por `gabi@acme.example`; liberar. A confirmação cita o `fabio`; o campo mantém o `gabi`, focado e sem `aria-invalid`; o papel volta a "Membro". Um novo envio manda o `gabi` e limpa o campo.
- [x] Guardar o e-mail como estava digitado no envio (valor cru, antes de o schema normalizar). No sucesso, depois do `setFocus('email')`: se o campo continua igual, limpa como hoje; se mudou, o valor atual fica **inteiro**. O papel volta a "Membro" nos dois casos. Os erros mostrados durante a digitação somem e o formulário volta a "não enviado". Caminho sugerido: `reset({ email: mantido, role: 'member' }, { keepDefaultValues: true })`, para o próximo `reset` continuar limpando.
- [x] Os testes atuais de sucesso (campo vazio, papel "Membro", foco no campo) continuam verdes.
- [x] `SCREENS.md` > Convite > Sucesso: o que foi digitado no e-mail durante o envio fica.
- [x] Commit `fix(web): e-mail digitado durante o envio`.

### Revisor e homologador
Teclado, 375px e mouse sobre os chips na vitrine e nas telas de projetos e membros. Criar equipe e falha da conta pelo teclado. Remover o próprio acesso. Digitar o próximo e-mail enquanto um convite é enviado.
