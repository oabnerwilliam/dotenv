# Navegação 03 — Grupo Equipe no rodapé do menu

**Estado:** a planejar (direcionamento) · **Branch:** `feat/nav-03-grupo-equipe` · **Depende de:** nav 01 (altura fixa do menu; o rodapé ancorado na base), nav 05 (menu só com o projeto aberto), nav 02 (padrão de grupo expansível) · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §2 · **Tela:** nova (Visão geral) e alterada (menu lateral)

Como membro, quero encontrar a equipe, os membros e as conexões num lugar só do menu lateral, separado do que é do projeto e do que é meu.

## Escopo

- O bloco da equipe sai do topo do menu lateral. No rodapé, antes de "Recolher", um **botão largo e preenchido** (token de superfície, sem contorno) com o **nome inteiro** da equipe e uma seta (`aria-expanded`). O nome longo corta com reticências e tem `title`.
- Abre **para cima**, com **Visão geral** (`/equipe`), **Membros** e **Conexões** (endereços de hoje, sem mudar). O miolo do menu rola por dentro, então abrir o grupo nunca tira "Recolher" da tela.
- Menu recolhido: o quadrado com a sigla abre um painel flutuante para cima, com os mesmos itens. Tela estreita: abre em linha, para baixo.
- **Visão geral** (`/equipe`): página nova, só leitura: nome, endereço (`env.app/slug`, em mono) e atalhos com resumo para Membros e Conexões, só com dados que a API já devolve. Conteúdo exato fechado ao planejar, com tela em `docs/design/screens/`.
- `AppShell`: `/equipe` entra na lista de páginas da equipe (sem depender da lista de projetos).
- Membros e Conexões **continuam no dropdown** até a história 04.

## Toca em

`SideNav.tsx`, `AppShell.tsx`, `router.tsx`, página nova em `features/team/` (ou onde a convenção pedir); testes `SideNav`, `AppShell`; e2e novo para a Visão geral e o grupo; `SCREENS.md` (menu lateral, "Menu da equipe"), `COMPONENTS.md`, telas `App-Casca*`.

## Ao planejar

- Conferir na API o que existe para a Visão geral (contagem de membros, estado das conexões); nada de endpoint novo sem decisão.
- Foco e teclado do grupo que abre para cima (primeiro item, Esc, volta do foco ao botão).
- Depois da nav 05, o miolo do menu é só o projeto aberto, e fora de um projeto (Membros, Conexões) o menu fica só com a equipe: o grupo Equipe passa a ser o conteúdo dessas telas. Conferir que o menu não parece vazio ali.
