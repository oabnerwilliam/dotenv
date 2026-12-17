# Chore 16 — Modal do ambiente centralizado e animado

**Estado:** concluída ([PR #133](https://github.com/oabnerwilliam/dotenv/pull/133)) · **Só front** · **Branch:** `chore/16-modal-centralizado` · **Depende de:** [chore 15](15-modal-do-ambiente.md) · **Tela alterada:** sim (modal do ambiente) · Pedido do usuário, 2026-12-17.

**História:** Como pessoa que usa o app, quero o modal do ambiente no meio da tela, entrando e saindo com um movimento suave, para que ele não fique preso ao topo nem apareça de repente.

**Spec:** [movimento no app](../../superpowers/specs/2026-12-17-env-movimento-design.md), aprovada em 2026-12-17.

## Decisões (usuário, 2026-12-17)

- Centralizar na vertical.
- Entra subindo, com fade; sai descendo, com fade.
- Altura fixa a partir de 768px: ver, editar e avisos não movem o topo nem o "Fechar".
- Outros modais e troca de rotas ficam documentados à parte ([17](17-movimento-nos-modais.md) e [18](18-movimento-entre-rotas.md)).

## Arquitetura

- `motion` 15, na forma leve: `LazyMotion features={domAnimation}` + `m` de `motion/react-m`.
- `LargeModal` declara entrada e saída. Quem usa desmonta o modal dentro de um `AnimatePresence` (no `BoardPage` e na vitrine); sem isso, fecha na hora.
- Enquanto sai, o modal continua montado, com as props antigas, mas o contexto do roteador anda. `useIsPresent()` diz que ele está de saída: nada nele responde.

## Restrições

- Números: desloca **24px**; entrada **250ms** `[0.33, 1, 0.68, 1]`; saída **180ms** `[0.4, 0, 1, 1]`.
- A partir de 768px: altura `min(780px, 100dvh - 5rem)`, centralizado. Abaixo: tela cheia.
- `prefers-reduced-motion`: sem animação (a regra de CSS não alcança JavaScript).
- Nenhum `<style>` novo (CSP). Nenhum arquivo do build acima de 500 KB.
- Não muda rotas, textos, ações nem destino do foco.

## O que mais pode quebrar (cada um tem teste)

1. Segundo Esc ou clique durante a saída: não volta duas páginas nem dispara ação.
2. Voltar e avançar no histórico rápido: o modal volta inteiro e responde.
3. Fechar pelo voltar do navegador com um modal de ação aberto: os dois somem juntos.
4. Movimento reduzido: abre e fecha na hora.
5. Ambiente longo em tela baixa: o corpo rola e o topo e o rodapé continuam visíveis.

## Tarefas

### 1. Posição e altura fixa

**Arquivos:** `apps/web/src/components/ui/LargeModal.tsx`; `e2e/board.spec.ts`.

- [x] e2e `o modal fica no meio e não muda de altura ao editar`: em 1280×900, a distância do topo do diálogo ao topo da janela é igual à da base (±1px), a altura é 780; após "Editar", a caixa é a mesma. Ver falhar.
- [x] No `Dialog.Content`, a partir de `md`: `inset-x-6`, `m-auto`, `h-[min(780px,calc(100dvh-5rem))]` (saem `top-10`, `bottom-auto` e o `max-h`). Sem `translate`, que disputaria o `transform` com a animação.
- [x] Ver passar; commit `feat(web): modal do ambiente no meio, com altura fixa`.

### 2. Movimento no `LargeModal`

**Arquivos:** criar `apps/web/src/lib/motion.ts`; modificar `LargeModal.tsx`, `apps/web/vite.config.ts`, `apps/web/src/pages/dev/Vitrine.tsx`; testes em `components/ui/__tests__/LargeModal.test.tsx` e `e2e/vitrine.spec.ts`.

**Produz:** `panelMotion` e `scrimMotion`, objetos com `initial`, `animate` e `exit` para espalhar num `m.div`.

- [x] Testes: `entra a partir de invisível` (o diálogo nasce com `opacity: 0`); `desmontado dentro de um AnimatePresence, sai antes de sumir` (logo após fechar ainda está no documento; depois some); `de saída, não recebe ponteiro`; `com movimento reduzido nasce visível e some na hora`. Ver falhar.
- [x] `Dialog.Overlay` e `Dialog.Content` com `asChild` sobre `m.div`, dentro de `LazyMotion`; `usePrefersReducedMotion()` troca para `initial={false}` sem `exit`; de saída, `style={{ pointerEvents: 'none' }}` (o do Radix é inline e vence classe).
- [x] Vitrine: `AnimatePresence` em volta do modal largo. Em `vitrine.spec`, a caixa em 375px passa a ser medida com `expect.poll` (a entrada desloca 24px).
- [x] `vite.config.ts`: `motion` em arquivo próprio (`motion`, `framer-motion`, `motion-dom`, `motion-utils`).
- [x] Ver passar; commit `feat(web): entrada e saída do modal largo`.

### 3. Saída no board

**Arquivos:** `features/board/BoardPage.tsx`, `features/environment/EnvModal.tsx`; `features/board/__tests__/BoardPage.test.tsx`.

- [x] Testes: `Esc duas vezes volta uma página só`; `voltar e avançar durante a saída deixa o modal aberto e respondendo`; `voltar no histórico com "Reservar" aberto tira os dois modais de uma vez`; o foco continua indo ao card. Ver falhar.
- [x] `BoardPage`: `<AnimatePresence>` com um único filho de chave fixa (um `Fragment`), e o `EnvModal` com `key={opened.id}` dentro: passar de um ambiente a outro não deixa dois diálogos.
- [x] `EnvModal`: `const present = useIsPresent()`; `close` e `onOpenChange` ignoram quando `!present`; os modais de ação e o "Descartar alterações?" só desenham com `present`.
- [x] Ajustar as asserções que esperavam o diálogo sumir na hora (`waitFor`). Ver passar; commit `feat(web): o modal do ambiente sai animado`.

### 4. Telas, documentos e backlog

**Arquivos:** `docs/design/screens/App-Ambiente*.html` (6), `docs/design/docs/{COMPONENTS,DESIGN}.md`, `docs/backlog/`.

- [x] Telas: no meio, com a altura fixa.
- [x] `COMPONENTS.md` ("Modal largo": posição, altura, movimento) e `DESIGN.md` (números do movimento, movimento reduzido).
- [x] Spec marcada como aprovada; esqueletos 17 e 18; índices do backlog.
- [x] `pnpm gates --all` (dependência nova), navegador em desktop e 375px, `revisor`, PR.
