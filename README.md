# .env

Quem está usando a homologação? Que branch está lá? Dá para subir a minha?

O **.env** é um gerenciador de ambientes de homologação que responde isso num lugar só: um board por projeto mostra se cada ambiente está **livre, reservado, em uso ou bloqueado**, qual ticket e quais branches estão nele e quem são o Dev e o QA.

Em desenvolvimento. A fase 1 é o controle manual; as integrações com GitHub e Jira vêm depois.

![Board do projeto Atlas com quatro colunas por status: um ambiente livre e dois em uso, um deles avisando que um serviço está em outra branch](docs/imagens/board.png)

## O que já funciona

- **Acesso:** login com Google; só entra quem é membro ou foi convidado. Quem usa mais de uma conta troca entre elas pelo menu do avatar.
- **Equipe:** convidar pessoas, cancelar convites, mudar papéis (admin ou membro) e remover membros.
- **Projetos:** criar, renomear, arquivar e navegar entre eles.
- **Configurações do projeto:** serviços, ambientes e regras (padrão do ticket, prazo das reservas e validação de branches).
- **Board:** os ambientes por status, com atualização automática; um clique numa contagem destaca a coluna.
- **Detalhes do ambiente:** ticket, branch e data de deploy de cada serviço, pessoas e a origem de cada dado.
- **Branches divergentes:** o board avisa quando um serviço não combina com os outros do mesmo ambiente.

## Em breve

- Editar o ambiente pela tela: uso, ticket, branches, Dev e QA.
- Reservar e liberar ambientes.
- Bloquear e desbloquear.
- Histórico do que mudou, quando e por quem.
- Manter fora da equipe quem foi removido, mesmo que troque o e-mail no Google.
- Publicação na internet. Por enquanto o app roda só localmente.
- Depois da fase 1: integrações com GitHub e Jira.

Como ainda não há edição, reserva nem bloqueio, os ambientes criados pela tela aparecem como livres e sem ticket, branches ou pessoas. As capturas usam dados fictícios gravados direto num banco de testes.

![Detalhes do ambiente Hydra: ticket, tabela de serviços com a branch e o deploy de cada um e o aviso de que o serviço batch diverge](docs/imagens/ambiente.png)

## Tecnologias e arquitetura

React + Vite + Tailwind CSS v4 · NestJS + Prisma · Supabase (Postgres e login) · monorepo pnpm.

O front usa o Supabase só para o login. Todos os dados passam pela API, que filtra cada consulta pela equipe de quem pediu; as tabelas ficam com RLS ligado e sem acesso público.

| Pasta             | Conteúdo                                   |
| ----------------- | ------------------------------------------ |
| `apps/web`        | interface em React                         |
| `apps/api`        | API em NestJS, com Prisma                  |
| `packages/shared` | contratos e regras usados pelos dois lados |
| `supabase`        | configuração do Supabase local             |
| `e2e`             | testes de ponta a ponta                    |

## Rodar localmente

Precisa de Node.js 22.14 ou mais novo da linha 22, pnpm 10.33 e Docker Desktop em execução. No PowerShell, na raiz do repositório:

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env
pnpm db:start
pnpm db:migrate
pnpm db:test:setup
pnpm exec playwright install chromium
```

Preencha as variáveis de ambiente, configure o [login com Google](docs/operacao/google-oauth.md) e ligue o app:

```powershell
pnpm dev
```

A web abre em <http://localhost:5173>. Variáveis, scripts, testes e problemas comuns estão no [guia de desenvolvimento](docs/operacao/desenvolvimento.md). Para construir e conferir as imagens Docker de produção, veja o [guia das imagens](docs/operacao/imagens.md); para subir tudo junto (proxy, login, banco e app), o [guia da montagem de produção](docs/operacao/producao-local.md).

## Documentos

- [Design da fase 1](docs/superpowers/specs/2026-11-25-env-fase1-design.md)
- [Roteiro](docs/superpowers/plans/2026-11-25-env-fase1.md) e [histórias](docs/backlog/)
- [Decisões de arquitetura](docs/adr/)
- [Guia de desenvolvimento](docs/operacao/desenvolvimento.md)
- [Login com Google no ambiente local](docs/operacao/google-oauth.md)
- [Telas de referência](docs/design/) (abra `index.html` no navegador)

Empresa, projetos, pessoas e ambientes que aparecem nos documentos e telas são fictícios.
