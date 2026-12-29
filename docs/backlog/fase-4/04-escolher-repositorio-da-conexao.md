# 04 — Escolher o repositório da conexão ao autorizar

**Estado:** concluída em 2026-12-29 · **Branch:** `feat/f4-04-repo-da-conexao` · **Depende de:** fase 4: 02 · **Spec:** fase 2, §5.3 · **Tela:** alterada (painel "Aviso do pipeline", formulário dos repositórios autorizados) · **Origem:** pergunta do usuário, 2026-12-29

Como admin, quero escolher o repositório numa lista, como faço ao criar um serviço, para não digitar `dono/nome` à mão.

## O que a história faz

Acima do campo "Repositório" entra o `Select` **"Escolher da conexão"**. Escolher um item preenche o campo; autorizar continua sendo o botão. Muda só o `web`: a lista vem de `GET /projects/:project/repositories`, que o modal de serviço já usa, e o `externalId` dela já é `dono/nome`.

## Decisões

1. (2026-12-29, usuário) **Atalho junto do texto**, e não um select no lugar dele: a autorização não depende de conexão de código, e a lista pode falhar ou vir incompleta.
2. O atalho só aparece para admin, quando a conexão de código do projeto é da **mesma plataforma** escolhida no formulário.
3. O que já está autorizado não é oferecido (sem diferenciar maiúsculas).
4. (2026-12-29, revisão) Conexão de **instalação própria** (com endereço base) não oferece o atalho: o job de lá não prova identidade para o .env (ADR 0014), e o repositório ficaria "Aguardando o primeiro aviso" para sempre.

## Critérios de aceite

- [x] Escolher preenche o campo, apaga o erro anterior dele e não autoriza sozinho.
- [x] Sem conexão, com conexão de outra plataforma ou de instalação própria, ou sem nada a oferecer, o atalho não aparece e o campo funciona como antes.
- [x] Lista que não vem, ou incompleta, é dita em texto.
- [x] O membro não vê o atalho e a lista não é pedida.
- [x] Funciona só com teclado, em desktop e a 375px.

## Plano

1. Testes de tela falhando, depois o `ConnectionPicker` em `apps/web/src/features/pipeline-notice/RepositoriesSection.tsx`.
2. Design: os HTMLs do painel com o formulário e a seção em `docs/design/docs/SCREENS.md`.
3. Ponta a ponta em `e2e/pipeline-notice.spec.ts`, com a lista da conexão interceptada.

## Fora de escopo

- Mudanças na API e na regra de autorização.
- Identidade do pipeline em instalação própria da plataforma de código (fora desde a história 02).
