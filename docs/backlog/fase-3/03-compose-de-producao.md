# 03 — Compose de produção, Caddy e migração

**Estado:** concluída ([PR #113](https://github.com/oabnerwilliam/dotenv/pull/113)) · **Branch:** `chore/f3-03-compose-de-producao` · **Depende de:** 01 e 02 · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" itens 1 a 4 e 10 · **Tela:** nenhuma

Como dono do app, quero subir tudo (proxy, front, API, login, banco e migração) com um só `docker compose up`, rodando na minha máquina com o meu domínio, para chegar à VPS com a montagem já provada.

## Critérios de aceite

- [x] Com o `infra/producao/.env` preenchido, um `docker compose up` sobe `db`, `auth`, `api`, `web` e `caddy`, e o `migrate` aplica as migrações e encerra antes de a API subir.
- [x] Só o `caddy` publica portas (80 e 443). O banco não tem porta nem saída para a internet.
- [x] `seudominio.example`, `api.` e `auth.` atendem em https, o http redireciona, e a CSP e o cache do front chegam como a imagem os manda.
- [x] A API alcança o login pela porta interna do Caddy e aceita o token emitido com o endereço público.
- [x] No endereço público do login, `/auth/v1/admin/*` e `/auth/v1/invite` respondem 404, e-mail/senha e telefone estão desligados, o cadastro está ligado, há limite por IP e o CORS libera só o front.
- [x] Se a migração falhar, a API nova não sobe.
- [ ] `down` seguido de `up` mantém os dados, o certificado (conferidos) e as sessões (não conferidas no teste; passou para a [04](04-vps-e-primeiro-deploy.md)).
- [x] O gerador de chaves não sobrescreve um `.env`, reemite só a chave de serviço e mostra a validade dela.
- [x] O `pnpm test` roda os testes do gerador, e o CI sobe a montagem inteira e a confere.
- [x] Login com o Google de verdade, no computador, com o domínio do usuário.
- [x] `infra/teste-gotrue/` apagada. Nenhum domínio real, segredo ou `.env` no git.

## Fora de escopo

VPS, DNS, firewall e Google de produção publicado (04). Publicar imagens e voltar versão (05). Backup (06). Limite por token de ingestão ([chore 14](../chore/14-limite-por-token-de-ingestao.md)). Compose separado de desenvolvimento: o mesmo compose, com outro `.env`, serve para testar no computador.

## Decisões

Do usuário, em 2026-12-12:
- **Login testado no computador com o domínio real**, que o usuário já tem. O domínio fica só no `.env`.
- **Limite por token de ingestão fica para história própria** (chore 14), junto com o que não conta no limite da API (404, 400 e 413).

Da sessão (ajustáveis):
- Tudo da montagem em `infra/producao/`.
- **Duas redes:** `borda` (`caddy`, `web`, `api`, `auth`) e `dados`, interna e sem internet (`db`, `migrate`, `auth`, `api`).
- **CORS do login** restrito ao front no Caddy (o GoTrue responde `*`).
- **HSTS** de um ano, sem `includeSubDomains`; `HSTS_SEGUNDOS=0` no computador.
- **Certificado:** `CADDY_CERTS=local_certs` no computador e no CI (autoridade própria do Caddy); vazio na VPS (Let's Encrypt). Sem HTTP/3, para o firewall da 04 ficar em 22, 80 e 443.
- **Migrações só para frente.** Logs do Docker com rotação (10 MB, 5 arquivos).

## O que a análise mostrou (2026-12-12)

- Neste computador, o Apache do XAMPP (serviço `Apache2.4`, início automático) ocupa as portas 80 e 443. O usuário o para durante o teste manual; a conferência automática usa portas altas.
- O Caddy não limita requisições sem um complemento. O limite do login é o do próprio GoTrue, que só vale com `GOTRUE_RATE_LIMIT_HEADER` e usa o primeiro valor do cabeçalho: o Caddy escreve `X-Real-IP` por cima do que o cliente mandar.
- No Caddy, `respond` roda depois de `handle`: o bloqueio do admin precisa ser um `handle` próprio, senão nunca executa.
- A API só confia em e-mail de identidade do Google. Uma conta criada pela Admin API recebe `not_invited` no `/me`, sem gravar nada: isso prova JWKS, emissor, audiência e Admin API sem Google.
- Variável opcional vazia não é o mesmo que ausente (`PUBLIC_API_URL=`, `TRUST_PROXY=`): as opcionais passam só pelo nome.
- `.dockerignore` já tira `infra/` das imagens; o `.gitignore` já ignora `.env` e libera `.env.example`.

## Plano de implementação

Execução na sessão principal (`superpowers:executing-plans`), com TDD, commits pequenos e revisor no fim.

**Arquitetura:** um `compose.yml` único para computador, CI e VPS; só o `.env` muda. O Caddy da borda atende os três endereços e uma porta interna `:8000`. Um script Node confere a montagem de dentro da rede.

**Restrições**
- Repositório público: nenhum segredo, domínio ou e-mail real; documentação usa `seudominio.example`; segredo nunca em `ARG`, imagem ou `VITE_*`.
- Nenhuma mudança em `apps/` nem em `packages/`. Se algo exigir, **parar e perguntar**.
- Imagens fixadas por versão e digest: Postgres 17 alpine, `supabase/gotrue:v2.197.0`, `caddy:2.11.9-alpine` e `node:22.24.0-alpine` (as duas últimas com os digests dos Dockerfiles).
- O compose não passa `AUTH_TEST_MODE`.
- Conferir a documentação das versões instaladas antes de usar `depends_on`, variável sem valor, `!override`, `handle`/`handle_path` e as variáveis do GoTrue.

**Foco da revisão**
1. Variações do caminho do admin (`/auth/v1/%61dmin/users`, `//admin`, `Admin`) com a chave de serviço válida: nenhuma chega ao GoTrue (tarefa 3).
2. `X-Real-IP` ou `X-Forwarded-For` forjados não escapam do limite do login (tarefa 3).
3. `.env` só com o obrigatório: a API sobe, e nenhuma opcional chega vazia (tarefa 2).
4. Reemitir a chave de serviço deixa as outras linhas idênticas, inclusive com CRLF e segredo com `$` (tarefa 1).
5. Migração falhando numa atualização: o guia diz o que acontece com o app que já estava no ar (tarefa 4).

### Tarefa 1: gerador de chaves

**Arquivos:** `infra/producao/chaves.mjs` e `infra/producao/__tests__/chaves.test.mjs` (movidos de `infra/teste-gotrue/`), `infra/producao/.env.example`

**Produz:**
- `gerarSegredos({ agora, validadeDias = 365 })` → `POSTGRES_PASSWORD`, `AUTH_DB_PASSWORD`, `GOTRUE_JWT_KEYS`, `GOTRUE_JWT_SECRET`, `SUPABASE_SECRET_KEY`, `CONNECTION_ENCRYPTION_KEY` (32 bytes em base64).
- `preencherEnv(modelo, segredos)` → o texto do `.env.example` com essas linhas preenchidas, entre aspas simples; `escreverEnv(caminho, modelo)` recusa sobrescrever (modo `0600`).
- `reemitirChaveDeServico(texto, { agora, validadeDias })` → `{ texto, expiraEm }`, assinada com a chave de `GOTRUE_JWT_KEYS` que tem `sign`; `validadeDaChave(token)` → `Date`.
- Comandos: sem argumento cria o `.env`; `servico` reemite; `validade` mostra a data.

`.env.example`: os segredos vazios; `DOMINIO`, `OWNER_EMAIL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET=''`, `CADDY_CERTS`, `HSTS_SEGUNDOS`; e as opcionais da API comentadas.

- [x] Testes, a partir dos atuais: todo segredo gerado tem linha no `.env.example` e sai preenchido; o `.env.example` não traz valor em nenhum segredo; a chave de cifra tem 32 bytes; reemitir muda só a linha `SUPABASE_SECRET_KEY`, mantém o `kid` e verifica com a chave pública, com CRLF preservado; `validade` devolve a data do `exp`; não sobrescreve.
- [x] Ver falhar (`node --test "infra/producao/__tests__/*.test.mjs"`), implementar, ver passar.
- [x] Commit: `chore(fase 3): leva o gerador de chaves para a montagem de produção`.

### Tarefa 2: banco, migração, login e API

**Arquivos:** `infra/producao/compose.yml`, `01-auth.sql` (movido), `Caddyfile` (só o `:8000`), `compose.conferir.yml`, `conferir.mjs`, `scripts/smoke-stack.mjs`, `package.json` (`smoke:stack`)

**Consome:** tarefa 1. **Produz:**
- Projeto `env-producao`; volumes `banco`, `caddy_dados`, `caddy_config`; imagens `env-producao-{api,migrate,web}:${TAG:-local}`.
- `smoke:stack`: cria um `.env` numa pasta temporária (`DOMINIO=env.test`, `CADDY_CERTS=local_certs`, dados fictícios, `TAG=conferencia`, portas `127.0.0.1:18080` e `:18443`), sobe com `-p env-conferencia`, roda o `conferir` e apaga tudo com `down -v`. Nunca lê nem escreve o `infra/producao/.env`.
- `compose.conferir.yml`: os três endereços como apelidos do `caddy` na rede `borda` e o serviço `conferir` (Node), com a raiz do certificado local em `NODE_EXTRA_CA_CERTS`.

Ordem: `db` saudável → `auth` e `migrate`; `migrate` concluído com sucesso → `api`. `restart: unless-stopped`, menos no `migrate`.

Login: as variáveis da tabela do [ADR 0009](../../adr/0009-gotrue-isolado.md), mais `GOTRUE_CORS_ALLOWED_HEADERS=apikey`, `GOTRUE_JWT_ADMIN_ROLES=service_role` e `GOTRUE_RATE_LIMIT_HEADER=X-Real-IP`.

API: `DATABASE_URL` para `db`, `SUPABASE_URL=http://caddy:8000`, `SUPABASE_JWT_ISSUER=https://auth.${DOMINIO}/auth/v1`, `WEB_ORIGIN`, `PUBLIC_API_URL`, `TRUST_PROXY=1`. Obrigatórias com `${NOME:?}`; opcionais só pelo nome.

- [x] `conferir.mjs`, item **Cadeia do login:** cria uma conta em `http://caddy:8000/auth/v1/admin/users`, assina um token ES256 (`sub` da conta, emissor público, `aud` e `role` `authenticated`, `app_metadata.provider: google`), chama `http://api:3333/me` → 200 com `state: not_invited`; token de outra chave → 401; apaga a conta.
- [x] Item **API:** `/health` com `database: up`.
- [x] Rodar `pnpm smoke:stack` e ver falhar; escrever o compose; ver passar.
- [x] Conferir com `docker compose config` que nenhuma variável opcional chega vazia.
- [x] Commit: `chore(fase 3): monta banco, migração, login e API no compose de produção`.

### Tarefa 3: a borda (Caddy e front)

**Arquivos:** `infra/producao/Caddyfile`, `compose.yml` (`web` e `caddy`), `conferir.mjs`

**Consome:** tarefa 2. O `web` recebe no build `VITE_API_URL=https://api.${DOMINIO}`, `VITE_SUPABASE_URL=https://auth.${DOMINIO}` e uma chave publicável qualquer (o GoTrue a ignora). Portas `'${PORTA_HTTP:-80}:80'` e `'${PORTA_HTTPS:-443}:443'`.

| Endereço | Destino |
|---|---|
| `{DOMINIO}` | `web:8080` |
| `api.{DOMINIO}` | `api:3333` |
| `auth.{DOMINIO}/auth/v1/admin*` | 404 |
| `auth.{DOMINIO}/auth/v1/*` | `auth:9999`, sem o prefixo, com `X-Real-IP` e `Access-Control-Allow-Origin` do front |
| `auth.{DOMINIO}`, o resto | 404 |
| `:8000/auth/v1/*` (interna) | `auth:9999`, sem o prefixo |

- [x] Itens do `conferir`, antes do Caddyfile: front 200 com CSP, `Cache-Control: no-store` e HSTS, inclusive num link direto; http redireciona para https; API libera o CORS do front e não o de outra origem; login com JWKS ES256 sem a parte privada, Google ligado, e-mail e telefone desligados, cadastro ligado; admin 404 público com a chave de serviço, em todas as variações do foco 1; `Access-Control-Allow-Origin` do front; ida ao Google com `redirect_uri=https://auth.{DOMINIO}/auth/v1/callback`; `redirect_to` de fora da lista volta para o front (testar pelo `/auth/v1/verify` com token inválido); por último, o limite: chamadas repetidas a `/auth/v1/token`, cada uma com um `X-Real-IP` diferente, chegam a 429 (quantidade conforme o padrão da versão).
- [x] Ver falhar, escrever o Caddyfile e os serviços, ver passar.
- [x] Commit: `chore(fase 3): põe o Caddy de borda com os três endereços`.

### Tarefa 4: endurecimento e operação

**Arquivos:** `compose.yml`, `scripts/smoke-stack.mjs`, `.github/dependabot.yml`

- [x] No `smoke:stack`: só o `caddy` tem porta publicada; a rede `dados` é interna; nenhum contêiner `api`, `web` ou `auth` roda como root.
- [x] `no-new-privileges` em todos; `cap_drop: [ALL]` em `api` e `auth`; em `web` e `caddy`, `cap_drop: [ALL]` com `cap_add: [NET_BIND_SERVICE]`. O `db` fica como vem (a partida dele troca de usuário).
- [x] Rotação de logs.
- [x] Dependabot: `docker-compose` em `/infra/producao`, sem versão principal.
- [x] À mão, com a pilha de conferência: `down` e `up` mantêm uma conta criada e o certificado; um `migrate` forçado a falhar não sobe a API, e anotar o que acontece com a API que já estava no ar (vai para o guia).
- [x] Commit: `chore(fase 3): endurece os contêineres de produção`.

### Tarefa 5: portões e CI

**Arquivos:** `package.json` (`test`), `scripts/lib/plan-gates.mjs`, `scripts/gates-changed.mjs`, `scripts/__tests__/plan-gates.test.mjs`, `.github/workflows/ci.yml`

- [x] Teste do `planGates`: mudou algo em `infra/`, o plano roda os testes de `infra`.
- [x] Implementar; o `pnpm test` roda `node --test "infra/**/__tests__/*.test.mjs"`.
- [x] Job `images` do CI: `pnpm smoke:stack` depois do `smoke:images`, sem segredo nenhum.
- [x] Commit: `chore(fase 3): confere a montagem de produção no CI`.

### Tarefa 6: guia e limpeza

**Arquivos:** `docs/operacao/producao-local.md` (novo), `docs/operacao/imagens.md`, `docs/adr/0009-gotrue-isolado.md`, `README.md` (se citar Docker), índices do backlog; apagar `infra/teste-gotrue/`

- [x] Guia: criar o `.env`, subir (`docker compose -f infra/producao/compose.yml up -d --build --wait`; `--build` porque o domínio entra no front), ler logs, reemitir a chave de serviço (também com `docker run` do Node, para a VPS), o que acontece se a migração falhar, e o teste com domínio no computador (tarefa 7).
- [x] Atualizar os caminhos no ADR 0009.
- [x] Commit: `docs(fase 3): documenta a montagem de produção e apaga o teste do GoTrue`.

### Tarefa 7: login com o Google no computador (com o usuário)

**Passos do usuário:**
1. Parar o Apache (`Stop-Service Apache2.4`, como administrador).
2. No arquivo `hosts`, apontar o domínio, `api.` e `auth.` para `127.0.0.1`.
3. No Google Cloud, cadastrar `https://auth.seudominio.example/auth/v1/callback` e a origem do front. Pode ser o cliente de produção, já que o endereço é o mesmo da VPS.
4. Preencher `DOMINIO`, `OWNER_EMAIL` e as credenciais no `infra/producao/.env`, com `CADDY_CERTS=local_certs` e `HSTS_SEGUNDOS=0`.
5. No navegador, aceitar o aviso de certificado nos três endereços. Se o domínio for `.dev` ou `.app`, o navegador não deixa aceitar: instalar o certificado local do Caddy e removê-lo depois (o guia ensina).

- [ ] Roteiro: entrar, criar a equipe, recarregar, entrar com uma segunda conta convidada, trocar de conta, sair; recriar o `auth` com o app aberto e continuar logado.
- [ ] Desfazer: tirar as linhas do `hosts`, `down`, `Start-Service Apache2.4`.

Resultado (2026-12-12): o usuário entrou com o Google, criou a equipe, usou o app e informou que deu certo. A segunda conta, a troca de conta e o `auth` recriado com o app aberto não foram relatados um a um. O "desfazer" fica com o usuário.
