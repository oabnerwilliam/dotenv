# README como vitrine: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O README apresenta o projeto, com duas telas reais, e o guia de desenvolvimento ganha arquivo próprio.

**Architecture:** Só documentação. As capturas saem de um teste Playwright temporário, que reaproveita os apoios do e2e (banco `env_test`) e é apagado antes do commit.

**Tech Stack:** Markdown, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-readme-vitrine-design.md`

## Global Constraints

- Texto em pt-BR; imagens com texto alternativo.
- Nada é descrito como pronto sem existir no app. Reservar, liberar, bloquear, editar ambiente e histórico só em "Em breve".
- Só dados fictícios (Acme, Atlas, Vega, Lyra, Hydra). Nenhum e-mail ou nome real.
- Nenhuma mudança em `apps/`, `packages/`, `e2e/` ou configuração no diff final.
- Branch `docs/readme-vitrine`, a partir da `main` atualizada. Conventional Commits em português, sem menção a Claude. `main` só por PR com squash.

## Review Focus

- Link relativo que quebra ao mudar de arquivo (o guia fica dois níveis abaixo da raiz): todo link deve abrir.
- Outro documento que aponta para o README esperando as instruções (`docs/operacao/google-oauth.md`): deve apontar para o guia.
- Imagem com dado real ou aviso de desenvolvimento visível: não pode aparecer.
- Imagem ilegível na largura do GitHub (cerca de 900px): nomes de ambiente e status devem ser lidos.
- Leitor entender que dá para reservar ou bloquear hoje: as colunas aparecem vazias, e o texto diz que as ações vêm depois.

---

### Task 1: Guia de desenvolvimento

**Files:**
- Create: `docs/operacao/desenvolvimento.md`
- Modify: `docs/operacao/google-oauth.md` (referência ao README, perto da linha 59)

**Interfaces:**
- Produces: `docs/operacao/desenvolvimento.md`, com as seções `Pré-requisitos`, `Primeira execução`, `Variáveis de ambiente`, `Scripts` e `Avisos`.

- [ ] **Step 1:** Criar o guia com o título `# Desenvolvimento no Windows` e o conteúdo atual de "Como rodar no Windows" do `README.md`, um nível de título acima. O texto não muda; o link do login passa a `google-oauth.md`.
- [ ] **Step 2:** Conferir contra `package.json`, os três `.env.example` e `supabase/config.toml`: cada script e cada variável do guia existe, e nenhum fica de fora. Corrigir o que divergir.
- [ ] **Step 3:** Em `google-oauth.md`, trocar o link `[README](../../README.md)` por `[guia de desenvolvimento](desenvolvimento.md)`.
- [ ] **Step 4:** Commit `docs: mover o guia de desenvolvimento para docs/operacao`.

### Task 2: Capturas

**Files:**
- Create: `docs/imagens/board.png`, `docs/imagens/ambiente.png`
- Temporário, nunca commitado: `e2e/capturas.spec.ts`

**Interfaces:**
- Consumes: `resetDb` (`e2e/support/db`), `loginAs` (`e2e/support/login`), `seedProject` e `SeedOptions` (`e2e/support/seed`).
- Produces: as duas imagens, nos caminhos acima.

- [ ] **Step 1:** Com o Supabase ligado, `pnpm dev` fechado e `pnpm db:test:setup` feito, escrever o spec temporário: equipe "Acme" e projeto "Atlas" criados pela tela, como em `createTeam` de `e2e/board.spec.ts`; ambientes `Vega` (livre), `Lyra` (em uso) e `Hydra` (em uso, com divergência), como no `ATLAS` do mesmo arquivo.
- [ ] **Step 2:** No spec, viewport 1280x720 com `deviceScaleFactor: 2` e tema padrão. `board.png`: `/p/atlas`. `ambiente.png`: drawer do `Hydra` (`/p/atlas/ambientes/hydra`). Esperar o conteúdo visível e as fontes (`document.fonts.ready`) antes de cada captura.
- [ ] **Step 3:** Rodar `pnpm codegen` e depois `pnpm exec playwright test e2e/capturas.spec.ts`. Esperado: 1 teste passa.
- [ ] **Step 4:** Abrir as duas imagens e conferir os itens de Review Focus sobre dados, legibilidade e colunas.
- [ ] **Step 5:** Apagar `e2e/capturas.spec.ts`; `git status` mostra só as imagens como novidade desta tarefa.
- [ ] **Step 6:** Commit `docs: adicionar capturas do board e do ambiente`.

### Task 3: README

**Files:**
- Modify: `README.md` (reescrito)

**Interfaces:**
- Consumes: o guia da Task 1 e as imagens da Task 2.

- [ ] **Step 1:** Reescrever na ordem da spec, com as seções: abertura sem título próprio (abaixo de `# .env`), imagem do board, `O que já funciona`, `Em breve`, imagem do ambiente, `Tecnologias e arquitetura`, `Rodar localmente`, `Documentos`.
- [ ] **Step 2:** Confirmar cada item de "O que já funciona" nas histórias com `**Estado:** concluída` e, em "Em breve", cobrir as histórias 08 a 12 e 16 (troca de e-mail) e as integrações com GitHub e Jira.
- [ ] **Step 3:** Em `Tecnologias e arquitetura`: a linha da stack, a tabela de pastas atual e uma frase sobre o limite entre as partes (o front usa o Supabase só para o login; os dados passam pela API).
- [ ] **Step 4:** Em `Rodar localmente`: pré-requisitos em uma linha (Node 22.14+, pnpm 10.33, Docker Desktop), o bloco de primeira execução, `pnpm dev`, o aviso de que é preciso preencher as variáveis e o link para o guia.
- [ ] **Step 5:** Em `Documentos`: spec da fase 1, roteiro e histórias, decisões de arquitetura (`docs/adr/`), guia de desenvolvimento, login com Google e telas de referência. Manter o aviso de dados fictícios.
- [ ] **Step 6:** Verificar: `pnpm exec prettier --check README.md` sem problemas; todo link e imagem relativos do README e dos dois guias apontam para um arquivo que existe; `git diff main --stat` só lista `README.md` e `docs/`.
- [ ] **Step 7:** Commit `docs: apresentar o projeto no README`.
