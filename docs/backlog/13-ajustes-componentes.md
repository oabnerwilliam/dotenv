# 13 — Ajustes nos componentes

**Estado:** a fazer · **Depende de:** 04 · **Origem:** sugestões das revisões (PRs #5, #9, #10 e #11)

Como pessoa usuária, quero que textos longos, o teclado e cliques repetidos não atrapalhem o uso, antes de as próximas telas reutilizarem os mesmos componentes.

## Critérios de aceite
- [ ] Texto longo sem espaços não cria rolagem horizontal em 375px em `Banner`, `Field` (rótulo, dica e erro), `Switch`, `ChipRadioGroup` e título do `Modal`.
- [ ] O ponto do `EnvName inline` mantém o tamanho quando o nome quebra linha.
- [ ] Passar o mouse sobre o chip marcado mantém o destaque de marcado.
- [ ] Com o seletor de projeto focado e fechado, digitar uma letra não troca de projeto; Enter, espaço e setas continuam abrindo a lista.
- [ ] "Tentar de novo" da falha de conta e o botão de "Criar equipe" não perdem o foco durante o envio.
- [ ] Duas ativações seguidas numa confirmação (arquivar projeto, cancelar convite, remover, mudar papel) enviam um pedido só.

## Fora de escopo
Props novas sem uso (`hint`, `className` e `error` nos demais controles), lista longa ou vazia no `Select`, Enter duplo fechando o modal.

## Plano de implementação

Escrito contra a `main` (`036a636`). O planejador confere antes de começar. Testes em `__tests__/` ao lado de cada pasta.

### Tarefa 1 — Texto longo e aparência [front]
**Arquivos:** `components/ui/{Banner,Field,fieldParts,Switch,ChipRadioGroup,Modal}.tsx`, `components/env/EnvName.tsx`, `pages/dev/Vitrine.tsx`, `e2e/vitrine.spec.ts`

O jsdom não calcula layout: o que depende de tamanho ou de CSS é testado no navegador.
- [ ] A vitrine ganha exemplos com 60 caracteres sem espaço em cada componente acima.
- [ ] e2e (vermelho primeiro): em 375px, `document.documentElement.scrollWidth` não passa de `clientWidth`, inclusive com o modal aberto; o ponto do `EnvName inline` mede 7px; o fundo do chip marcado é o mesmo com e sem o mouse em cima.
- [ ] `wrap-anywhere` e `min-w-0` nos textos; `shrink-0` no ponto; no chip, hover só quando desmarcado (`data-[state=unchecked]:`), e altura mínima no lugar da fixa para o texto quebrar.
- [ ] Commit `fix(web): texto longo e estados nos componentes`.

### Tarefa 2 — Seletor de projeto [front]
**Arquivos:** `components/ui/Select.tsx`

O Radix troca o valor por digitação mesmo com a lista fechada. Na nav isso navega sem a pessoa pedir (WCAG 3.2.2).
- [ ] Teste (vermelho primeiro): no `Select compact`, digitar uma letra com o gatilho focado não chama `onValueChange`; Enter, espaço e seta abrem a lista.
- [ ] No gatilho `compact`, `onKeyDown` chama `preventDefault` para caractere imprimível diferente de espaço, sem Ctrl, Alt ou Meta. Conferir na versão instalada do Radix que o `preventDefault` impede o tratamento padrão. O `Select` de formulário não muda.
- [ ] Commit `fix(web): letra não troca de projeto`.

### Tarefa 3 — Foco e envio repetido [front]
**Arquivos:** `app/layout/SessionError.tsx`, `pages/CreateTeamPage.tsx`, `features/members/ConfirmModal.tsx`, `features/projects/ProjectArchiveModal.tsx`
- [ ] Testes (vermelho primeiro): durante a nova tentativa e durante a criação, o botão segue focado, com `aria-disabled`, e ativá-lo não envia de novo; dois cliques seguidos em cada confirmação fazem um pedido; depois de uma falha, dá para tentar de novo.
- [ ] `SessionError` passa a usar `RetryButton`. "Criar equipe" usa `aria-disabled` e uma trava com `useRef`, como o `InviteForm`.
- [ ] Nas confirmações, a trava com `useRef` é liberada quando o pedido termina (`onSettled`).
- [ ] Commit `fix(web): foco e envio repetido`.

### Revisor e homologador
Teclado, 375px e mouse sobre os chips na vitrine e nas telas de projetos e membros.
