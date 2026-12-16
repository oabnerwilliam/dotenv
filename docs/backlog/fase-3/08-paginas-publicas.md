# 08 — Páginas públicas: sobre, privacidade e termos

**Estado:** concluída em 2026-12-16 ([PR #128](https://github.com/oabnerwilliam/dotenv/pull/128)); falta o usuário criar os segredos do contato e colar os links no Google, depois do deploy · **Branch:** `feat/f3-08-paginas-publicas` · **Depende de:** nada no código; os links só valem no Google depois da [04](04-vps-e-primeiro-deploy.md) · **Spec:** [páginas públicas](../../superpowers/specs/2026-12-16-env-paginas-publicas-design.md) · **Tela:** três novas (`/sobre`, `/privacidade`, `/termos`) e a de login alterada

> Execução na sessão principal (`superpowers:executing-plans`), com TDD, commits pequenos e revisor no fim.

Como dono do app, quero páginas públicas que expliquem o dotenv, a privacidade e os termos, para o Google aceitar o app em produção.

## Critérios de aceite

- [x] `/sobre`, `/privacidade` e `/termos` abrem sem login, por link direto e depois de recarregar; logado também abre, sem redirecionar.
- [x] Cada uma tem link para as outras; o login tem links para as três. O `/` não muda.
- [x] O nome e o e-mail do responsável vêm do build; o build de produção falha sem eles.
- [x] O guia de exclusão de dados foi executado no banco local, duas vezes seguidas, sem erro.
- [x] O guia do Google diz quais links colar no Branding.

## Plano de implementação

**Objetivo:** três páginas públicas no React, com o contato vindo do build, e o guia que cumpre a promessa de exclusão.

**Arquitetura:** rotas sem guarda, carregadas sob demanda, numa moldura comum sobre o `AuthLayout`. O contato segue o caminho dos `VITE_*`: segredo do GitHub (ou `.env` da VPS) → `build-args` → JavaScript.

**Tecnologias:** React, React Router, Tailwind v4, Zod, Vitest, Playwright, `node:test`.

**Restrições**
- Repositório público: nenhum nome, e-mail ou domínio real. Fictícios: `Responsável de exemplo`, `contato@acme.example`, `seudominio.example`.
- O app se chama **dotenv** no texto das páginas novas. O logo `.env_` e o "Entrar no .env" não mudam.
- Só tokens existentes; alvos ≥ 44px; desktop e 375px.
- Nenhuma mudança na API, no banco ou em `packages/shared`.

**Foco da revisão**
1. Pessoa logada abre `/privacidade`: vê a página e continua logada (tarefa 2).
2. API fora do ar: as três páginas aparecem assim mesmo (tarefa 2).
3. Contato vazio, só com espaços ou e-mail sem `@`: o build para e diz qual variável (tarefa 1).
4. Nome ou e-mail muito longo a 375px: quebra a linha, sem rolagem lateral (tarefa 2).
5. Rodar o guia de exclusão de novo na mesma pessoa, ou nela sendo o último admin: não quebra nada e o guia avisa antes (tarefa 3).

### Tarefa 1: contato do responsável no build

**Arquivos:**
- Mudar: `apps/web/src/lib/env.ts`, `apps/web/docker/csp.mjs`, `apps/web/Dockerfile`, `apps/web/.env.example`
- Mudar: `infra/producao/compose.yml`, `infra/producao/.env.example`, `.github/workflows/build.yml`, `infra/producao/__tests__/workflows.test.mjs`, `scripts/smoke-images.mjs`, `scripts/smoke-stack.mjs`, `docs/operacao/vps.md`
- Testes: `apps/web/src/lib/__tests__/env.test.ts`, `apps/web/docker/__tests__/csp.test.mjs`

**Produz:**
- `env.VITE_CONTATO_NOME: string` e `env.VITE_CONTATO_EMAIL: string`. Ausente **ou vazio** vale o fictício (`Responsável de exemplo`, `contato@acme.example`); e-mail inválido é erro de configuração.
- No compose: `VITE_CONTATO_NOME: ${CONTATO_NOME}` e `VITE_CONTATO_EMAIL: ${CONTATO_EMAIL}`. No Build: `${{ secrets.CONTATO_NOME }}` e `${{ secrets.CONTATO_EMAIL }}`.

- [x] **Testes que falham**
  - `env.test.ts`: `usa o contato fictício quando ausente ou vazio`; `recusa e-mail de contato sem @`, com a mensagem citando `VITE_CONTATO_EMAIL`.
  - `csp.test.mjs` (juntar as duas variáveis ao `VARS`): para nome `''`, nome `'   '`, e-mail `''` e e-mail `'sem-arroba'`, o script sai com código 1, cita a variável e não cria o arquivo.
  - `workflows.test.mjs`: o teste dos `VITE_*` passa a esperar 5 e a trocar qualquer `${X}` por `${{ secrets.X }}`.
- [x] **Ver falhar:** `pnpm --filter @env/web test` e `node --test "infra/**/__tests__/*.test.mjs"`.
- [x] **Implementar.** A conferência do contato fica no bloco de linha de comando do `csp.mjs`, junto da conferência da chave publicável. No Dockerfile, os dois `ARG` antes desse `RUN`. `smoke-images.mjs` e `smoke-stack.mjs` passam valores fictícios. No `compose.yml`, **sem** `:?`: na VPS que só baixa imagens, as variáveis podem faltar.
- [x] **Guia:** em `vps.md`, as duas variáveis na tabela do `.env` e na tabela de segredos do GitHub.
- [x] **Ver passar:** os dois comandos acima.
- [x] **Commit:** `feat(web): contato do responsável como variável de build`

### Tarefa 2: páginas, rotas e links

**Arquivos:**
- Criar: `apps/web/src/pages/public/{PublicPage,AboutPage,PrivacyPage,TermsPage}.tsx`, `apps/web/src/app/layout/PublicLinks.tsx`
- Criar: `apps/web/src/pages/__tests__/publicPages.test.tsx`, `e2e/public-pages.spec.ts`, `docs/design/screens/App-Publica-Sobre.html`, `docs/design/screens/App-Publica-Privacidade.html`
- Mudar: `apps/web/src/app/router.tsx`, `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/pages/__tests__/LoginPage.test.tsx`, `docs/design/screens/App-Login.html`, `docs/design/docs/SCREENS.md`

**Consome:** `env.VITE_CONTATO_NOME`, `env.VITE_CONTATO_EMAIL`.

**Produz:**
- `PublicPage({ title: string, children: ReactNode })`: `AuthLayout`, um `article` de largura máxima 680px com o `h1` e o `PublicLinks` no fim; define `document.title` como `<title> · dotenv` e o devolve ao anterior ao sair.
- `PublicLinks()`: `nav` com `aria-label="Informações"` e os links "Sobre o dotenv" (`/sobre`), "Política de privacidade" (`/privacidade`) e "Termos de serviço" (`/termos`).

- [x] **HTML das telas** (`App-Publica-*.html` e os links no `App-Login.html`), com os mesmos primitivos do login. Só estados de foco, desktop e 375px: as páginas não buscam dados.
- [x] **Testes que falham** (`publicPages.test.tsx`, com `renderApp`)
  - `cada página abre sem sessão`: `/sobre` → `h1` "dotenv"; `/privacidade` → "Política de privacidade"; `/termos` → "Termos de serviço"; o `nav` "Informações" tem os três links.
  - `a política mostra o responsável e um link mailto:contato@acme.example`.
  - `logado, a página abre sem redirecionar` (`seedSession`, `meAnswers(MEMBER)`): o `h1` continua sendo o da política.
  - `abre com a API fora do ar`.
  - No `LoginPage.test.tsx`: trocar o "não há link" pelos três links; a ordem do Tab passa do botão para os links.
- [x] **Ver falhar:** `pnpm --filter @env/web test publicPages LoginPage`
- [x] **Implementar.** Três rotas sem guarda no `router.tsx`, com `lazyPage` e `PageChunk frame="auth"`. No login, abaixo do cartão: "Ao entrar, você concorda com os Termos de serviço e a Política de privacidade." (os dois nomes são links) e o link "Sobre o dotenv". Textos abaixo, palavra por palavra. E-mail e nome com `break-words`.
- [x] **e2e** (`public-pages.spec.ts`): sem login, abrir cada endereço direto, recarregar e conferir o `h1`; a 375px, `scrollWidth <= clientWidth`.
- [x] **Ver passar:** o comando acima e `pnpm gates e2e/public-pages.spec.ts e2e/auth.spec.ts`
- [x] **Commit:** `feat(web): páginas públicas de apresentação, privacidade e termos`

### Tarefa 3: guia de exclusão e passos no Google

**Arquivos:** criar `docs/operacao/excluir-dados.md`; mudar `docs/operacao/google-oauth.md` e `docs/operacao/operacao.md` (link para o guia).

- [x] **Guia de exclusão**, na ordem:
  1. Conferir que o pedido veio do e-mail da conta.
  2. Se a pessoa está numa equipe: encerrar reservas e bloqueios dela e removê-la pelo app. Se for o último admin, promover outra pessoa antes.
  3. Numa transação no banco: `users` recebe nome `Pessoa removida`, e-mail `removido-<id>@invalid`, sem foto e com `supabase_id` novo; apagar `memberships`, `invites` (pelo e-mail, lido **antes** da troca) e `join_requests` dela; apagar a linha em `auth.users` e as linhas dela em `auth.audit_log_entries`.
  4. Procurar o nome dela nos campos Dev e QA (`environments`) e no `data` de `events`; trocar por `Pessoa removida`.
  5. Responder à pessoa: as cópias do backup expiram em até 9 semanas. Depois de restaurar um backup, repetir as exclusões feitas desde a data dele (manter a lista fora do repositório).
- [x] **Ensaiar** no banco local com uma conta fictícia, duas vezes: a segunda não acha nada e não dá erro.
- [x] **Google:** em `google-oauth.md`, uma seção de produção: em Branding, página inicial `https://seudominio.example/sobre`, política `/privacidade`, termos `/termos`, domínio em "Domínios autorizados", nome do app `dotenv`; verificação de marca e Search Console como opcionais.
- [x] **Commit:** `docs(fase 3): guia de exclusão de dados e links do Google`

## Textos das páginas

`<nome>` e `<email>` são as variáveis de contato; o e-mail é sempre um link `mailto:`. Cada item em negrito é um `h2`.

### /sobre

**Título:** dotenv

O dotenv é um painel para equipes de desenvolvimento acompanharem e reservarem seus ambientes de homologação. Ele mostra quem está usando cada ambiente, para qual tarefa e com quais versões dos serviços.

**O que dá para fazer**
- Ver num só lugar o estado de cada ambiente.
- Reservar um ambiente ou bloqueá-lo, dizendo o motivo.
- Consultar o histórico do que aconteceu.
- Conectar as plataformas de código e de tarefas da equipe para preencher informações de deploys e tarefas.

**Acesso**
A entrada é pela conta do Google. O dotenv usa apenas o nome, o e-mail e a foto da conta.

**Contato**
`<nome>` — `<email>`

### /privacidade

**Título:** Política de privacidade

Última atualização: 16 de dezembro de 2026.

Esta política diz quais dados o dotenv trata e o que faz com eles. O responsável é `<nome>`, contato `<email>`.

**Dados da sua conta do Google**
Ao entrar com o Google, o dotenv recebe seu nome, seu e-mail e o endereço da sua foto de perfil. Ele não pede acesso ao Gmail, ao Drive, à agenda nem a outros dados da sua conta.

**Dados criados pelo uso**
- A equipe de que você participa, seu papel, convites e pedidos de entrada.
- Projetos, ambientes, serviços, reservas, bloqueios, anotações e o histórico dessas ações.
- Nomes de pessoas responsáveis (Dev e QA) e dados de tarefas e deploys, digitados pela equipe ou lidos das plataformas que ela conectar.
- Registros do serviço de login, como o endereço IP e o navegador usados para entrar.

**Para que usamos**
Para você entrar no app, saber quem faz parte da equipe e mostrar quem está usando cada ambiente. Os dados do Google não são usados para nenhuma outra finalidade.

**Quem vê**
Os membros da sua equipe veem seu nome, e-mail, foto e o que você fez nos ambientes. Se a equipe for marcada como visível, o nome dela aparece na busca para outras pessoas logadas. Os administradores de uma equipe em que você pede para entrar veem seu nome, e-mail e foto, e quem você convida vê seu nome e e-mail.

**Com quem compartilhamos**
Não vendemos dados, não exibimos publicidade e não usamos seus dados para treinar modelos de inteligência artificial. Os dados só passam por quem é necessário para o app funcionar: o Google (login), o provedor do servidor, o provedor que armazena as cópias de segurança e as plataformas que a sua equipe conectar, que recebem as consultas feitas pelo app, como números de tarefas e textos de busca. Também podem ser entregues quando a lei exigir.

**Plataformas conectadas**
Quando uma equipe conecta a sua plataforma de código ou de tarefas, o dotenv guarda a chave de acesso cifrada e a usa apenas para ler repositórios, deploys, pull requests e tarefas.

**No seu navegador**
O dotenv guarda a sua sessão e preferências de tela no armazenamento do navegador. Não usa cookies de publicidade nem ferramentas de medição de audiência.

**Proteção**
O acesso é por HTTPS, cada equipe só enxerga os próprios dados, as chaves de integração são cifradas e as cópias de segurança são cifradas antes de sair do servidor.

**Por quanto tempo**
Os dados da sua conta ficam guardados até você pedir a exclusão, mesmo que você saia da equipe. As cópias de segurança são apagadas em até 9 semanas.

**Seus direitos**
Pela Lei Geral de Proteção de Dados (Lei 13.709/2018), você pode pedir acesso, correção ou exclusão dos seus dados escrevendo para `<email>`. Respondemos em até 15 dias. Na exclusão, seu nome, e-mail e foto são apagados; o histórico da equipe continua, sem identificar você.

**Mudanças**
Se esta política mudar, a nova versão aparece nesta página com a data. Mudanças no uso dos dados do Google serão avisadas no app.

### /termos

**Título:** Termos de serviço

Última atualização: 16 de dezembro de 2026.

Ao entrar no dotenv, você concorda com estes termos.

**O serviço**
O dotenv é um painel para organizar o uso de ambientes de homologação, oferecido de graça por `<nome>`.

**Sua conta**
Você entra com a sua conta do Google e responde pelo que for feito com ela. Administradores de uma equipe controlam quem participa dela.

**O que não pode**
Usar o app para algo ilegal, tentar acessar dados de outra equipe, atacar ou sobrecarregar o serviço, ou guardar nele senhas e dados sensíveis fora dos campos de conexão.

**Seu conteúdo**
O que a equipe cadastra continua sendo dela. Você garante que pode informar esses dados.

**Sem garantias**
O serviço é oferecido como está. Ele pode ficar fora do ar, mudar ou ser encerrado, e não há garantia de que os dados nunca serão perdidos. Na medida permitida pela lei, o responsável não responde por prejuízos decorrentes do uso.

**Encerramento**
Você pode parar de usar quando quiser e pedir a exclusão dos seus dados. Contas que descumprirem estes termos podem ser suspensas.

**Lei aplicável**
Valem as leis do Brasil.

**Contato**
`<email>`
