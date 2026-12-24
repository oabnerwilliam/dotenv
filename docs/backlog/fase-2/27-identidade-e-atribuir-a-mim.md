# 27 — Identidade do membro nas plataformas e "atribuir a mim"

**Estado:** a planejar · **Branch:** `feat/f2-27-identidade-e-atribuir-a-mim` · **Depende de:** 06 (GitHub), 08 (Jira), 20 (Dev e QA); nav 04 (menu do usuário, concluída) · **Spec:** fase 2, §5.1 (portas), §11 (credenciais) · **Tela:** nova (identidades no perfil do usuário) e alterada (Dev e QA no modal do ambiente, onde se editam no lugar desde a 30) · **Decidido em 2026-12-11** (era pendência)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como pessoa da equipe, quero que o .env saiba qual sou eu no gerenciador de tarefas e na plataforma de código, para me atribuir como Dev ou QA com um clique e para o sistema reconhecer o que é meu.

## Direção

- Cada membro liga a **sua conta do gerenciador** (Jira) e **da plataforma de código** (GitHub), escolhendo a si mesmo numa lista buscada com o token da conexão do projeto. **Sem login próprio** nas plataformas (OAuth por pessoa fica fora, como na spec da fase 2).
- **"Atribuir a mim"** no Dev e no QA: preenche com a identidade do membro e casa com o responsável do gerenciador, sem depender de o nome escrito bater. O Dev deixa de ser só texto (modelo muda).
- Habilita, em outras histórias:
  - **Dev e QA no "Usar" de ambiente reservado** ([21](21-botao-usar.md), decisão de 2026-12-11). A 21 saiu só com quem reservou e o admin (`canUse` em `packages/shared/src/use-environment.ts`); esta história acrescenta o Dev e o QA.
  - Saber o **autor de um deploy** (o GitHub informa quem criou o deployment), por exemplo para dizer no aviso da [25](25-deploy-em-ambiente-reservado.md) quem fez o deploy no ambiente reservado.
  - Filtro **"meus ambientes"** no board.

## A ver no planejamento

- Uma história só ou duas: "atribuir a mim" só com o nome do membro, como valor manual, cabe antes e sem identidade.
- Onde ficam as identidades: perfil do usuário (pendência "Tela de configurações do usuário") ou por conexão.
- O que fazer com os Dev e QA já gravados como texto (migração: continuam como texto até alguém atribuir).
- Mais de um gerenciador ou plataforma por equipe: uma identidade por conexão.
- Busca de usuários no Jira Cloud com e-mail oculto: buscar por nome.
