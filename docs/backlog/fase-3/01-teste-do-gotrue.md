# 01 — Teste descartável do GoTrue isolado

**Estado:** concluída ([PR #108](https://github.com/oabnerwilliam/dotenv/pull/108)) · **Branch:** `chore/f3-01-teste-do-gotrue` · **Depende de:** nada (primeira da fase; roda no computador do usuário, sem VPS) · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" itens 2 a 4 e "Decisões em aberto" · **ADR:** [0009](../../adr/0009-gotrue-isolado.md) · **Tela:** nenhuma

Como dono do app, quero provar que o GoTrue sozinho (sem o Supabase completo) atende o que a API e o front exigem do login, para decidir com evidência se a hospedagem própria do login é viável antes de construir a infra em cima dela.

## Critérios de aceite

- [x] `conferir.mjs` passa inteiro, do computador (`http://127.0.0.1:54321`) e de dentro da rede do Docker (`http://proxy:8000`).
- [x] As migrações do app aplicam no mesmo Postgres do GoTrue, sem mudança, e toda tabela do app fica com RLS ligado.
- [x] O roteiro de login (tarefa 3) passa inteiro, com a API alcançando o GoTrue por um endereço diferente do emissor do token.
- [x] Nenhum arquivo de `apps/` ou `packages/` muda.
- [x] ADR 0009 com a decisão e o resultado de cada item. Se algo falhar e não se resolver só com configuração, **parar e perguntar** (volta a escolha entre a opção A e a B completa da spec).

## O que a análise mostrou (2026-12-12)

Conferido no código do app e no código do GoTrue (`supabase/auth`).

- **As rotas do GoTrue ficam na raiz.** `supabase-js` e a API chamam `${SUPABASE_URL}/auth/v1/...`. Um proxy precisa retirar o prefixo, também no caminho interno. Contradiz o `api ─► auth:9999` do desenho da spec.
- **`GOTRUE_DISABLE_SIGNUP` bloqueia o primeiro login pelo Google** de qualquer conta nova, inclusive de quem foi convidado. O cadastro fica ligado; desligam-se e-mail/senha e telefone. O acesso continua decidido pela API (ADR 0002).
- **CORS:** o GoTrue não libera o cabeçalho `apikey` por padrão, e o `supabase-js` o envia. Precisa de `GOTRUE_CORS_ALLOWED_HEADERS=apikey`.
- **Chave secreta:** não existe `sb_secret_…` fora do Supabase. `SUPABASE_SECRET_KEY` passa a ser um JWT `role: service_role` assinado com a nossa chave ES256, com validade. A publicável pode ser qualquer texto, porque o GoTrue a ignora.
- **Banco:** o GoTrue exige, antes de subir, o papel `supabase_auth_admin`, o schema `auth` e o `search_path` do papel (`hack/init_postgres.sql` do projeto deles).

## Decisões

- **A API alcança o GoTrue pelo proxy interno** (usuário, 2026-12-12). Sem mudança de código. Descartados: a API usar o endereço público (dependeria de DNS e certificado) e mudar o código da API.
- **Os arquivos do teste ficam em `infra/teste-gotrue/`** (usuário, 2026-12-12). A história 03 parte deles e apaga a pasta.
- O proxy atende em `127.0.0.1:54321`, com o Supabase local parado: o cliente OAuth de desenvolvimento serve sem mudar nada no Google.
- GoTrue `v2.197.0`, a mesma versão do Supabase local (CLI 2.122.1), para desenvolvimento e produção se comportarem igual.
- Banco do teste na porta `55432`, para nunca ser confundido com o do Supabase local.
- Ids de conta: o GoTrue novo emite ids novos. Não há dados reais em produção, então não há migração de contas.

## Plano de implementação

**Como saiu:** os sete passos do roteiro passaram. No passo 4 usou-se "Sair de todas as contas" (com duas contas, "Sair" passa para a outra). No passo 6 o contêiner do login foi recriado, o que cobre o reinício. A conferência de CORS aceita `*`, que o GoTrue responde e não deixa restringir.

Execução na sessão principal (`superpowers:executing-plans`), com revisor no fim.

**Arquitetura:** Docker Compose com `db` (Postgres), `auth` (GoTrue) e `proxy` (Caddy, que retira `/auth/v1`). A API e o front rodam no computador, como hoje, com as variáveis trocadas na hora por um script; nenhum `.env` existente é editado.

**Restrições**

- Repositório público: nenhum segredo, e-mail ou domínio real no git. `infra/teste-gotrue/.env` já é ignorado pelo `.gitignore`.
- Scripts `.mjs` sem dependências (Node 22: `crypto`, `fetch`, `util.parseEnv`).
- Testes unitários em `__tests__/`.
- Imagens: `supabase/gotrue:v2.197.0`, `postgres:17-alpine`, `caddy:2-alpine`, `node:22-alpine`.

**Arquivos** (todos em `infra/teste-gotrue/`)

| Arquivo | Responsabilidade |
|---|---|
| `chaves.mjs` | Gera o `.env` do teste: chave ES256, chave de serviço e senhas do banco |
| `__tests__/chaves.test.mjs` | Testes do gerador |
| `compose.yml` | `db`, `auth`, `proxy` e o serviço avulso `conferir` |
| `Caddyfile` | Retira `/auth/v1` e repassa ao GoTrue |
| `01-auth.sql` | Papel, schema e `search_path` do GoTrue, na criação do banco |
| `conferir.mjs` | Confere o que a API e o front exigem; apaga uma conta de teste |
| `rodar.mjs` | Roda um comando do app apontado para o teste |
| `README.md` | Como subir, conferir, fazer o roteiro e desmontar |

### Tarefa 1: gerador de chaves

**Produz:** `gerarSegredos({ agora = Date.now(), validadeDias = 365 } = {})` → `{ GOTRUE_JWT_KEYS, GOTRUE_JWT_SECRET, SERVICE_ROLE_KEY, POSTGRES_PASSWORD, AUTH_DB_PASSWORD }` (todos texto) e `escreverEnv(caminho)`, que recusa sobrescrever. Executado direto, escreve `infra/teste-gotrue/.env`.

- `GOTRUE_JWT_KEYS`: lista JSON com um JWK privado EC P-256, com `kid`, `alg: "ES256"`, `use: "sig"` e `key_ops: ["sign","verify"]`. No `.env`, entre aspas simples.
- `SERVICE_ROLE_KEY`: cabeçalho `{alg: "ES256", kid, typ: "JWT"}` e claims `{role: "service_role", iss: "teste-gotrue", iat, exp}`. Assinatura com `dsaEncoding: 'ieee-p1363'`.
- Senhas e `GOTRUE_JWT_SECRET`: 32 bytes aleatórios em hexadecimal (cabem em URL de conexão).

- [x] Escrever os testes: `a chave de servico e verificada pela parte publica` (assinatura válida, `kid` igual ao do JWK, `role === 'service_role'`, `exp - iat === 365 * 86400`); `a chave privada serve para assinar` (`key_ops` contém `sign`, `crv === 'P-256'`); `cada geracao e unica`; `nao sobrescreve um env existente` (`escreverEnv` lança e o arquivo fica como estava).
- [x] `node --test "infra/teste-gotrue/__tests__/*.test.mjs"` → falha (módulo não existe).
- [x] Implementar `chaves.mjs`.
- [x] Mesmo comando → 4 testes passam.
- [x] Commit: `chore(fase 3): gera as chaves do teste do GoTrue`.

### Tarefa 2: montagem e conferência automática

**Consome:** o `.env` da tarefa 1 e o `.env` da raiz (credenciais Google).
**Produz:** GoTrue em `http://127.0.0.1:54321/auth/v1` e `http://proxy:8000/auth/v1`; Postgres em `127.0.0.1:55432`; `node conferir.mjs` e `node conferir.mjs apagar <email>` (base em `BASE`, padrão `http://127.0.0.1:54321`).

Primeiro o `conferir.mjs` (é o teste da tarefa). Uma linha `OK`/`FALHOU` por item; código de saída 1 se algum falhar:

| Item | Pedido | Esperado |
|---|---|---|
| No ar | `GET /auth/v1/health` | 200; imprime a versão |
| Chaves públicas | `GET /auth/v1/.well-known/jwks.json` | 1 chave, `kty EC`, `alg ES256`, sem `d` |
| Provedores | `GET /auth/v1/settings` | `external.google` ligado, `email` e `phone` desligados, `disable_signup` falso |
| CORS | `OPTIONS /auth/v1/token`, `Origin: http://localhost:5173`, pedindo `apikey,authorization,content-type,x-client-info,x-supabase-api-version` | origem e `apikey` liberados |
| Admin | `GET /auth/v1/admin/users` sem token, com token de outra chave e com `SERVICE_ROLE_KEY` | 401, 403 e 200 |
| Conta inexistente | `GET /auth/v1/admin/users/<uuid aleatório>` | 404 com `error_code` ou `code` igual a `user_not_found` (ADR 0004) |
| Sem senha | `POST /auth/v1/signup` com e-mail `.example` | recusado (4xx) |
| Ida ao Google | `GET /auth/v1/authorize?provider=google&redirect_to=http://localhost:5173/auth/callback` sem seguir | 302 para `accounts.google.com` com `redirect_uri=http://127.0.0.1:54321/auth/v1/callback` |

`apagar <email>`: procura a conta em `/admin/users` e faz `DELETE`; sai com 1 se não achar.

- [x] Escrever `conferir.mjs` e rodá-lo → tudo falha (nada no ar).
- [x] `docker ps`: se houver outro Supabase ligado, pedir ao usuário antes de parar. `pnpm db:stop`.
- [x] Escrever `01-auth.sql` (senha via `\getenv`), `Caddyfile` (`auto_https off`, site `:8000`, `handle_path /auth/v1/*` → `auth:9999`, resto 404) e `compose.yml` (projeto `env-teste-gotrue`; `db` com `healthcheck` e volume próprio; portas só em `127.0.0.1`; `conferir` em um `profile`, com `BASE=http://proxy:8000` e a pasta montada só leitura).
- [x] Variáveis do `auth`: `API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1`; `GOTRUE_API_HOST=0.0.0.0`; `GOTRUE_API_PORT=9999`; `GOTRUE_DB_DRIVER=postgres`; `GOTRUE_DB_DATABASE_URL` com `supabase_auth_admin`; `GOTRUE_SITE_URL=http://localhost:5173`; `GOTRUE_URI_ALLOW_LIST=http://localhost:5173/auth/callback`; `GOTRUE_JWT_KEYS`; `GOTRUE_JWT_SECRET`; `GOTRUE_JWT_ISSUER=http://127.0.0.1:54321/auth/v1`; `GOTRUE_JWT_AUD=authenticated`; `GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated`; `GOTRUE_JWT_ADMIN_ROLES=service_role`; `GOTRUE_JWT_EXP=${JWT_EXP:-3600}`; `GOTRUE_EXTERNAL_EMAIL_ENABLED=false`; `GOTRUE_EXTERNAL_PHONE_ENABLED=false`; `GOTRUE_EXTERNAL_GOOGLE_ENABLED=true`, `_CLIENT_ID`, `_SECRET`, `_REDIRECT_URI`; `GOTRUE_CORS_ALLOWED_HEADERS=apikey`.
- [x] Subir: `docker compose -f infra/teste-gotrue/compose.yml --env-file .env --env-file infra/teste-gotrue/.env up -d --wait`.
- [x] `conferir.mjs` do computador e de dentro da rede (`... run --rm conferir`) → tudo `OK`. Nome de variável que o GoTrue não aceite é corrigido aqui e anotado para o ADR.
- [x] Commit: `chore(fase 3): sobe o GoTrue isolado com proxy e conferência`.

### Tarefa 3: o app de verdade sobre o teste

**Consome:** tarefa 2. **Produz:** resultado de cada passo do roteiro, para o ADR.

`rodar.mjs <comando...>` roda o comando com `DATABASE_URL` (porta 55432), `SUPABASE_URL=http://localhost:54321`, `SUPABASE_JWT_ISSUER=http://127.0.0.1:54321/auth/v1` e `SUPABASE_SECRET_KEY=SERVICE_ROLE_KEY`. O endereço e o emissor diferentes reproduzem o desenho da VPS. O `.env` das apps não sobrescreve variáveis já definidas.

- [x] Escrever `rodar.mjs` e o `README.md`.
- [x] `node infra/teste-gotrue/rodar.mjs pnpm --filter @env/api exec prisma migrate deploy` → todas as migrações aplicadas.
- [x] No `psql` do `db`: `select tablename from pg_tables where schemaname='public' and not rowsecurity and tablename <> '_prisma_migrations'` → nenhuma linha; o schema `auth` tem as tabelas do GoTrue.
- [x] `node infra/teste-gotrue/rodar.mjs pnpm dev` e o roteiro abaixo. **Os logins no Google são do usuário.**

| # | Passo | Passa quando | O que prova |
|---|---|---|---|
| 1 | Entrar com o `OWNER_EMAIL` e criar a equipe | abre a página do projeto | PKCE, token ES256, emissor, `getUserById` e e-mail verificado |
| 2 | Recarregar | continua logado | sessão |
| 3 | Convidar a segunda conta; "Adicionar conta" com ela | entra como membro e a troca entre as duas funciona | cadastro de conta nova e uma sessão por conta (ADR 0005) |
| 4 | "Sair" | volta ao login e o log do `auth` mostra o `POST /logout` aceito | logout |
| 5 | Subir o `auth` com `JWT_EXP=120`, entrar e esperar 3 min | segue logado e a API responde | renovação pelo proxy |
| 6 | `docker compose restart auth` com o app aberto | segue logado | chaves fixas fora do contêiner |
| 7 | `conferir.mjs apagar <segunda conta>` e entrar de novo com ela | volta como o mesmo membro e a API registra a religação no log | conta apagada reconhecida (ADR 0004) |

- [x] Commit: `chore(fase 3): roda o app sobre o GoTrue isolado`.
- [x] Desmontar: `docker compose ... down -v` (apaga só o volume do teste) e `pnpm db:start`.

### Tarefa 4: registrar a decisão

- [x] `docs/adr/0009-gotrue-isolado.md`: contexto, decisão, alternativas (Supabase Cloud só para login, Supabase completo, login próprio), o resultado de cada critério, o que a produção precisa configurar e os riscos (operar e atualizar o GoTrue; validade e troca da chave de serviço e da chave de assinatura).
- [x] Spec de infra: proxy interno no desenho e nos itens 2 e 3; cadastro, CORS e chave de serviço; "Quando executar" (o usuário puxou a fase 3 em 2026-12-12 e pausou a fase 2 e a navegação).
- [x] História 03: caminho interno e variáveis confirmadas. História 04: chave de serviço e de assinatura nos segredos.
- [x] `fase-3/README.md` e `docs/backlog/README.md`: estado e ordem atuais.
- [x] `pnpm gates`, revisor, destinos das sugestões, PR `chore(fase 3): prova o login com o GoTrue isolado`.

## Foco da revisão

1. Convidado com conta Google nova entra no primeiro acesso (roteiro 3).
2. O navegador não é barrado por CORS (conferência "CORS").
3. Token vencido com a aba aberta renova sem deslogar (roteiro 5).
4. Reiniciar o GoTrue não derruba sessões (roteiro 6).
5. Chave de serviço errada é recusada como erro, nunca como `user_not_found`, para a API não religar contas que existem (conferências "Admin" e "Conta inexistente").
