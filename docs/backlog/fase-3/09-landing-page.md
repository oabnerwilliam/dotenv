# 09 — Landing page no `/`

**Estado:** concluída · **PR:** [#134](https://github.com/oabnerwilliam/dotenv/pull/134) · **Branch:** `feat/f3-09-landing-page` · **Depende de:** nada · **Spec:** [desenho](../../superpowers/specs/2026-12-17-env-landing-design.md), sobre a [especificação da landing](../../design/docs/Especificação%20—%20LANDING.md) · **Tela:** nova ([env-landing-D.html](../../design/screens/env-landing-D.html))

> Execução na sessão principal (`superpowers:executing-plans`), com TDD, uma etapa por vez, e revisor no fim. Em 2026-12-17 o usuário pediu para seguir de forma autônoma até o merge, sem parar entre as etapas.

Como visitante sem login, quero uma página que mostre o que o dotenv faz, para decidir se vale entrar.

## Critérios de aceite

- [x] `/` sem login mostra a landing; com login, segue para o projeto como hoje; ao sair pela tela inicial, vai para `/login`.
- [x] Rolar é fluido, medido na página real; a cortina, o palco e os blocos se comportam como na especificação.
- [x] Com movimento reduzido, tudo aparece no estado final.
- [x] Sem rolagem lateral em 1440, 1024, 768 e 375px; o que é clicável tem 44px e funciona pelo teclado.
- [x] Nada anuncia o que o app não faz; o rodapé liga para Sobre, Privacidade e Termos.

## Fluidez medida

Build de produção, Chromium sem tela, rolando 10px por quadro, em 2026-12-17. O limite para 60 quadros é 16,7 ms. Não houve teste em celular real, Safari ou Firefox.

| Cenário | Processador principal por quadro |
|---|---|
| 1440×900, 4× mais lento | 11,6 ms |
| 390×844, 6× mais lento | 15,8 ms |

A parcela de quadros atrasados oscilou demais nesta máquina (pouca memória livre) para servir de comparação.

## Plano de implementação

**Objetivo:** a landing pública em `/`, fiel ao desenho, com os tokens e primitivos do app.

**Arquitetura:** `LandingGate`, em volta da casca, escolhe no `/` entre a landing (carregada à parte) e o app. A landing é só apresentação, com dados fixos em `data.ts`, sem API. Blocos das seções em CSS (`animation-timeline: view()`); cortina, barra de progresso e card do palco com `motion`.

**Tecnologias:** React, React Router, Tailwind v4, `motion` 15, Vitest, Playwright.

**Restrições**
- Nenhum hex fora do `index.css`; só tokens. Nada de `lowercase` por JavaScript.
- Repositório público: só dados fictícios.
- Sem mudança na API, no banco ou em `packages/shared`. Sem dependência nova.
- Sem busca ⌘K em nenhum texto.
- Na tela a marca é `.env`; o título da aba é `dotenv`.
- Ilustrações (chips, botões e cards de exemplo) são `span`/`div`, sem foco; os painéis de exemplo têm `aria-hidden` e o rótulo "Dados de exemplo.".

**Foco da revisão**
1. API fora do ar e sem sessão: a landing aparece inteira (tarefa 1).
2. Abrir ou recarregar `/#palco`: cai na seção e o palco mostra o estado do bloco lido (tarefa 3). O navegador não restaura a posição neste app, porque o conteúdo chega depois.
3. Rolar muito rápido, ida e volta: o palco não fica num estado diferente do texto visível (tarefa 3).
4. Janela baixa (1280×600) e 375px: o palco não cobre o texto nem passa da tela (tarefa 3).
5. Navegador sem `animation-timeline`: nenhum bloco some (tarefa 4).

### Tarefa 1: rota, topo e primeira dobra (paradas)

**Arquivos:**
- Criar: `apps/web/src/app/LandingGate.tsx`, `apps/web/src/features/landing/{LandingPage,LandingNav,Hero,BoardMock}.tsx`, `apps/web/src/features/landing/{data.ts,landing.css}`
- Testes: `apps/web/src/app/__tests__/LandingGate.test.tsx`, `apps/web/src/features/landing/__tests__/LandingPage.test.tsx`, `e2e/landing.spec.ts`
- Mudar: `apps/web/src/app/router.tsx`, `apps/web/src/test/renderApp.tsx` (importar a landing), `apps/web/src/app/__tests__/RequireMember.test.tsx` (tirar `/` do "leva ao login"), `e2e/auth.spec.ts`, `e2e/accounts.spec.ts`

**Produz:**
- `LandingGate({ home, children }: { home: boolean; children: ReactNode })`: envolve a casca em todas as telas de membro (árvore idêntica entre rotas). Mostra a landing só no `/` (`home`) e só se **não havia sessão guardada** ao abrir (`hasStoredSession(activeAccount.storageKey)`) e ninguém entrou desde então; nos outros casos devolve `children`, e a guarda de sempre cuida do resto.
- `LandingPage()`, sem props.
- `data.ts`: `type MockRow = { label: string; value: string; tone: 'status' | 'mono' | 'ok' | 'warn' | 'block' }`, `type MockCard = { name: string; type: 'Interno' | 'Externo'; rows: MockRow[] }`, `HERO_COLUMNS: { status: EnvStatus; title: string; token: string; cards: MockCard[] }[]`.

- [x] **Testes que falham**
  - `LandingGate.test.tsx`: `sem sessão, / mostra a landing e não guarda destino` (h1 "Qual ambiente está livre agora?", caminho `/`); `a landing aparece com a API fora do ar`; `com sessão, o membro vai para o projeto`; `ao sair pela tela inicial, vai para o login`; `sessão guardada que já não vale leva ao login`; `quem entra por outra aba passa ao app e, ao sair, vai para o login`.
  - `LandingPage.test.tsx`: os dois links "Começar" têm `href="/login"`; o `nav` "Seções" tem "Por quê" `#hoje`, "Estados" `#palco`, "Como funciona" `#como`, "Recursos" `#recursos`; o título da aba é `dotenv`; não há texto `⌘K`.
- [x] **Ver falhar:** `pnpm --filter @env/web test LandingGate LandingPage`
- [x] **Implementar.** Aparência: `env-landing-D.html`, linhas 64–90; dados: linhas 226–238. `lazyPage` + `PageChunk frame="auth"`. Reaproveitar `buttonClass`, `EnvName size="sm"`, `Tag`, `Logo`, `.env-column`, `.env-card`, `.scanline`. A caixa do board de exemplo corta o excesso (`overflow-hidden`), sem mexer no `body`. Abaixo de 768px o topo fica só com o logo e "Começar".
- [x] **e2e:** `landing.spec.ts` em 1440 e 375: h1 visível, `scrollWidth <= clientWidth`, "Começar" chega em `/login`, axe sem violações. Em `auth.spec.ts` e `accounts.spec.ts`, quem esperava o redirecionamento de `/` passa a esperar a landing (ou a abrir `/p/...`, quando o teste é sobre a guarda).
- **Decidido em 2026-12-17:** a landing cita GitHub e Jira; `neutralidade.test.ts` abre exceção para `features/landing` e o desenho.
- [x] **Ver passar:** `pnpm gates e2e/landing.spec.ts e2e/auth.spec.ts e2e/accounts.spec.ts`
- [x] **Mostrar ao usuário** em 1440 e 375.

### Tarefa 2: cortina e barra de progresso

**Arquivos:** criar `features/landing/useCurtain.ts`; mudar `Hero.tsx`, `LandingNav.tsx`, `LandingPage.tsx`, `landing.css`.

**Produz:** `useCurtain(marker: RefObject<HTMLElement | null>): { opacity: MotionValue<number>; transform: MotionValue<string> }`; o bloco `.landing-curtain` que envolve as próximas seções.

- [x] **Testes que falham:** `com movimento reduzido, o topo não recebe estilo de rolagem` (`setReducedMotion(true)`); e2e: rolando 640px, o topo continua no lugar e com opacidade menor que 0.5; a barra vai de 0 a 1.
- [x] **Implementar.** `LazyMotion features={domAnimation}` na página. Cortina: `useScroll({ target: marker, offset: ['start start', 'end start'] })`, `marker` de 640px no topo. Opacidade `1 → 0.12`; `transform` por extenso, `'scale(1) translateY(0px)' → 'scale(0.93) translateY(-28px)'`, sem função no `useTransform`. Barra: `'scaleX(0)' → 'scaleX(1)'`. Topo `sticky`, bloco seguinte como na especificação §1.
- [x] **Conferir** em Chromium que há animações ligadas à rolagem (`document.getAnimations()` com `ScrollTimeline`/`ViewTimeline`).
- [x] **Ver passar e mostrar.**

### Tarefa 3: palco dos quatro estados

**Arquivos:** criar `features/landing/{Stage,StageCard}.tsx`, `useActiveStep.ts`; mudar `data.ts`, `LandingPage.tsx`, `landing.css`.

**Produz:** `useActiveStep(container, stage): number` (0 a 3, pelos `[data-step]`; `stage` é o palco, medido nas telas estreitas); `STAGE_STEPS` em `data.ts`, com `status`, `token`, `title`, `text`, `rows`, `warn?`, `people?`, `action?`.

- [x] **Testes que falham:** começa no estado 0, com o card "Reservar ambiente" como ilustração (não é botão); ao simular o observador no bloco 2, o card mostra "O batch ainda está em main, fora da branch da feature."; os quatro títulos são `h3` sob um `h2`; o painel é `aria-hidden`; sem `IntersectionObserver`, fica no 0. e2e: rolar até cada bloco troca o estado; a altura do painel não muda; `/#palco` direto; pulo até o fim e volta; 1280×600 e 375.
- [x] **Implementar.** Especificação §3 e linhas 246–255 e 335–365 do HTML. Um `IntersectionObserver` com `rootMargin: '-49% 0px -49% 0px'` lado a lado (nas telas estreitas, o meio do espaço abaixo do palco). Troca do card com `AnimatePresence mode="popLayout"`, curta, dentro do painel de altura mínima fixa.
- [x] **Ver passar e medir a fluidez.**

### Tarefa 4: hoje, três passos, recursos e dia a dia

**Arquivos:** criar `features/landing/{Problem,Steps,Bento,More}.tsx`; mudar `data.ts`, `LandingPage.tsx`, `landing.css`.

**Produz:** a classe `.rv`, só dentro de `@supports (animation-timeline: view())`.

- [x] **Testes que falham:** um `h2` por seção, com os textos da especificação; o bento tem quatro blocos, sem "Busca"; "dia a dia" tem três colunas; nenhum chip ou botão ilustrativo recebe foco. e2e: em cada seção, com movimento reduzido, os blocos têm opacidade 1.
- [x] **Implementar.** Especificação §2, §4, §5 e §6; textos copiados do HTML (linhas 95–194 e 240–278) para `data.ts`. Grade do bento: 4+2 e 3+3; abaixo de 900px, tudo em uma coluna. `.rv`: `rise linear both`, `animation-range: entry 0% entry 55%`.
- [x] **Ver passar.**

### Tarefa 5: chamada final, rodapé e fechamento

**Arquivos:** criar `features/landing/{FinalCta,LandingFooter}.tsx`; mudar `LandingPage.tsx`, `docs/design/docs/SCREENS.md`, este arquivo e os índices do backlog.

- [x] **Testes que falham:** "Começar agora" tem `href="/login"`; o rodapé tem o `nav` "Informações" (`PublicLinks`); a página tem um só `h1`. e2e: só com teclado, do topo ao rodapé; 1024 e 768 sem rolagem lateral; axe na página inteira.
- [x] **Implementar.** Especificação §7 e §8. Rolagem suave das âncoras só na landing, e só sem movimento reduzido.
- [x] **Registrar** a tela em `SCREENS.md`.
- [x] **Fechar:** `pnpm gates --all`, medir a fluidez, conferir no navegador, revisor.
