# 02 — Dockerfiles de produção e `trust proxy`

**Estado:** concluída ([PR #109](https://github.com/oabnerwilliam/dotenv/pull/109)) · **Branch:** `chore/f3-02-dockerfiles-de-producao` · **Depende de:** 01 · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" itens 5 e 6 · **Tela:** nenhuma nova (um estado de erro e um de carregamento com componentes existentes)

Como dono do app, quero imagens de produção enxutas e seguras da API e do front, e a API identificando o IP real do cliente atrás de um proxy, para o compose (03) rodar o que vai para a VPS sem remendo.

## Critérios de aceite

- [x] A imagem da API é multi-estágio, roda sem root, atende na `PORT` (padrão 3333), tem `HEALTHCHECK` que exige o banco de pé e não carrega devDependencies nem o CLI do Prisma.
- [x] O mesmo `Dockerfile` gera a imagem de migração (alvo `migrate`), que aplica `prisma migrate deploy` e encerra.
- [x] A imagem do front é própria, serve os arquivos estáticos com um Caddy sem root na porta 8080, abre link direto e não usa `vite preview`.
- [x] O front envia CSP com nonce por carregamento, e o app publicado não gera nenhuma violação (login de teste, modal, menu e seletor).
- [x] Com `TRUST_PROXY=1`, o limite de requisições conta o IP do cliente; com o padrão 0, o `X-Forwarded-For` é ignorado.
- [x] Em produção a API não sobe sem `PUBLIC_API_URL`, nem com ela ou `WEB_ORIGIN` em `http` fora de `localhost`.
- [x] O JavaScript é dividido por rota, nenhum arquivo passa de 500 kB e uma aba antiga depois de um deploy pede para recarregar em vez de ficar em branco.
- [x] Todo pedido do front à API tem prazo.

## Fora de escopo

Compose, Caddy da borda, TLS e HSTS (03). Publicar imagens (05). Aviso no painel quando o endereço do trecho for `http` (a exigência de `https` em produção o torna desnecessário).

## Decisões

Do usuário, em 2026-12-12:
- **Front em imagem própria** com um Caddy pequeno; o Caddy da borda (03) só repassa. Descartados: arquivos dentro do Caddy da borda e contêiner que só copia os arquivos.
- **CSP com nonce por carregamento.** Descartados: `unsafe-inline` para estilos e deixar a CSP para a 03.
- **Migração em imagem à parte.** Descartado: CLI do Prisma na imagem da API.
- **Dividir o JavaScript e dar prazo aos pedidos entram aqui** (pendências da antiga 12).

Da sessão (ajustáveis):
- `TRUST_PROXY` é o número de proxies na frente da API: inteiro de 0 a 10, padrão 0.
- As exigências de `https` e de `PUBLIC_API_URL` valem só com `NODE_ENV=production`; `?` e `#` são recusados sempre.
- `HEALTHCHECK` da API exige `database: up`.
- Imagens base fixadas por versão e digest, atualizadas pelo Dependabot.
- A conferência das imagens roda num job de CI à parte.

## O que a análise mostrou (2026-12-12)

- `req.ip` é o que o `ThrottlerGuard` conta; sem `trust proxy`, atrás do Caddy a API inteira teria um limite só.
- O Radix injeta `<style>` em tempo de execução: `Dialog` e `DropdownMenu` pelo `react-remove-scroll` (lê o nonce do `get-nonce`), e `Select.Viewport` pela propriedade `nonce`.
- O Zod 4 testa `new Function`, o que a CSP registra como violação; `z.config({ jitless: true })` evita.
- O avatar vem do Google (`https`, `googleusercontent.com`).
- O `.env.docker` local usa `NODE_ENV=test` e `PORT=3000`: nada muda para a API. O front passa a ser mapeado com `-p 5173:8080`.
- O `pnpm-lock.yaml` resolve o `prisma` como dependência par do `@prisma/client`: o CLI pode entrar no `pnpm deploy --prod` (a tarefa 2 confere e remove).

## Plano de implementação

Execução na sessão principal (`superpowers:executing-plans`), com TDD, commits pequenos e revisor no fim.

**Arquitetura:** dois Dockerfiles multi-estágio, com a raiz do repositório como contexto. A API sai em dois alvos (`migrate` e o final). O front sai como Caddy + `dist` + um trecho de CSP gerado no build. Um script sobe as três imagens contra o Supabase local e o Playwright confere o app publicado.

**Restrições**
- Repositório público: nenhum segredo, domínio ou e-mail real; documentação usa `seudominio.example`; segredo nunca em `ARG`, imagem ou `VITE_*`.
- Nada de afrouxar a CSP abaixo do que está na tarefa 3; se ela quebrar algo que o nonce não resolve, **parar e perguntar**.
- Node 22, pnpm 10.33.0 (do `packageManager`), Caddy 2. Sem dependência nova além de `get-nonce` 1.0.1 (já no lockfile).
- Conferir a documentação da versão instalada antes de usar `pnpm deploy`, `trust proxy`, `templates` do Caddy e `lazy` do React.

**Foco da revisão**
1. Aba aberta durante um deploy: o arquivo antigo dá 404 e a pessoa vê "Recarregar", não tela em branco (tarefas 3 e 4).
2. Gravação que estoura o prazo pode ter acontecido no servidor: o texto não convida a repetir e os dados são relidos (tarefa 5).
3. `X-Forwarded-For` forjado com `TRUST_PROXY=1` não troca o IP contado (tarefa 1).
4. Nonce repetido por cache: o HTML não é guardado e cada carregamento tem outro, inclusive em link direto (tarefas 3 e 6).
5. Build do front sem uma das `VITE_*`, ou com barra ou caminho na URL: falha no build ou gera só a origem (tarefa 3).

### Tarefa 1: proxy confiável e exigências de produção

**Arquivos:** `apps/api/src/config/env.ts`, `apps/api/src/config/__tests__/env.spec.ts`, `apps/api/src/app.setup.ts`, `apps/api/test/auth.int-spec.ts`, `apps/api/.env.example`

**Produz:** `Env.TRUST_PROXY: number`; `configureApp` aplica `trust proxy` (a aplicação é `NestExpressApplication`).

- [x] Testes de `loadEnv`: `TRUST_PROXY` padrão 0; aceita `'2'`; recusa `'-1'`, `'11'` e `'1.5'`. Com `NODE_ENV=production`: falha citando `PUBLIC_API_URL` se ausente ou `http://api.acme.example`; falha citando `WEB_ORIGIN` se `http://acme.example`; aceita `http://localhost:3333`, `http://127.0.0.1:3333` e `http://[::1]:3333`. Sem `production`, nada disso é exigido. `PUBLIC_API_URL` com `?` ou `#` (inclusive vazios) falha sempre.
- [x] Rodar e ver falhar; implementar; rodar e ver passar.
- [x] Integração, `limite de requisições atrás de um proxy` (`TRUST_PROXY=1`, limite 3): três pedidos com `X-Forwarded-For: 203.0.113.7` passam e o quarto dá 429; o mesmo com `203.0.113.8` ainda passa; `X-Forwarded-For: 198.51.100.1, 203.0.113.7` dá 429 (vale o último salto). O teste existente, com 0, continua passando sem mudança.
- [x] Ver falhar, aplicar `app.set('trust proxy', env.TRUST_PROXY)`, ver passar.
- [x] `.env.example`: `TRUST_PROXY` comentado e o texto de `PUBLIC_API_URL` atualizado.
- [x] Commit: `chore(fase 3): configura o proxy confiável e as exigências de produção`.

### Tarefa 2: imagens da API e da migração

**Arquivos:** `apps/api/Dockerfile` (reescrito), `apps/api/docker/healthcheck.mjs`, `apps/api/docker/__tests__/healthcheck.test.mjs`, `apps/api/package.json` e `packages/shared/package.json` (`"files": ["dist"]`), `.dockerignore`

**Produz:** `docker build -f apps/api/Dockerfile -t env-api .` e `... --target migrate -t env-migrate .`

- [x] Teste do `healthcheck.mjs` (`node --test`, ligado ao `pnpm test` da API): sai 0 com `{status:'ok',database:'up'}`; sai 1 com `database:'down'`, com 500 e sem ninguém ouvindo. Porta de `PORT`, padrão 3333.
- [x] Ver falhar; implementar; ver passar.
- [x] Reescrever o `Dockerfile`: `build` (instala só `@env/api...`, gera o client, compila, `pnpm --filter @env/api deploy --prod --legacy`); `migrate` (CLI, `prisma.config.ts`, schema e migrações; `CMD` `prisma migrate deploy`; usuário `node`); final (só o resultado do deploy, `NODE_ENV=production`, `USER node`, `EXPOSE 3333`, `HEALTHCHECK`, `CMD ["node","dist/main.js"]`). O final é o último estágio, para ser o alvo padrão.
- [x] Construir os dois alvos. Na imagem final, conferir que `node_modules/.pnpm` não tem `prisma@`, `typescript@`, `@nestjs+cli@` nem `jest@`. Se o `prisma` vier como dependência par, removê-lo do resultado do deploy no estágio `build` e conferir que a API ainda sobe.
- [x] Commit: `chore(fase 3): reescreve a imagem da API e separa a migração`.

### Tarefa 3: imagem do front e CSP

**Arquivos:** `apps/web/Dockerfile` (reescrito), `apps/web/docker/Caddyfile`, `apps/web/docker/csp.mjs`, `apps/web/docker/__tests__/csp.test.mjs`, `apps/web/index.html`, `apps/web/src/lib/csp.ts` e `__tests__/`, `apps/web/src/main.tsx`, `apps/web/src/components/ui/Select.tsx`, `apps/web/package.json`

**Produz:** `buildCsp({ apiUrl, supabaseUrl }): string` (em `csp.mjs`, que executado direto grava o trecho importado pelo Caddyfile); `cspNonce: string | undefined` em `lib/csp.ts`; `docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=… --build-arg VITE_SUPABASE_URL=… --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=… -t env-web .`

A política, exata:

```
default-src 'self'; style-src 'self' 'nonce-{http.request.uuid}'; img-src 'self' https://*.googleusercontent.com; connect-src 'self' <origem da API> <origem do Auth>; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'
```

Mais `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e sem o cabeçalho `Server`. O HSTS fica na borda (03).

- [x] Testes do `buildCsp` (`node --test`, ligado ao `pnpm test` do web): `https://api.acme.example/` vira `https://api.acme.example`; URL com caminho vira só a origem; URL ausente ou que não é `http(s)` lança. Executado sem a chave publicável, o script sai com 1.
- [x] Ver falhar; implementar; ver passar.
- [x] Testes de `lib/csp.ts`: lê o nonce de `<meta name="csp-nonce">`; devolve `undefined` sem a meta ou com o marcador `{{…}}` ainda literal (desenvolvimento); importar o módulo chama `setNonce` e liga o `jitless`. Teste do `Select`: o `<style>` do viewport recebe o nonce.
- [x] Ver falhar; implementar (`import './lib/csp'` como primeiro import do `main.tsx`; `<meta name="csp-nonce" content='{{placeholder "http.request.uuid"}}'>` no `index.html`); ver passar.
- [x] Caddyfile: `admin off`, `auto_https off`, `:8080`, `encode zstd gzip`; `/assets/*` com `Cache-Control: public, max-age=31536000, immutable` e **404** quando não existe; o resto com `try_files {path} /index.html`, `templates` e `Cache-Control: no-store`.
- [x] `Dockerfile`: estágio de build (só `@env/web...`) e final `caddy:2-alpine` com `dist` e o Caddyfile, usuário sem privilégio, `EXPOSE 8080`, `HEALTHCHECK` por `wget`.
- [x] Construir, subir e conferir com `curl`: `/`, link direto `/p/x/historico`, `/assets/nao-existe.js` (404), cabeçalhos, e nonce do corpo igual ao do cabeçalho e diferente a cada pedido.
- [x] Commit: `chore(fase 3): serve o front numa imagem própria com CSP`.

### Tarefa 4: JavaScript dividido por rota

**Arquivos:** `apps/web/src/app/router.tsx`, `apps/web/src/app/layout/AppShell.tsx`, `apps/web/src/app/layout/PageChunk.tsx` e `__tests__/`, `apps/web/vite.config.ts`, `apps/web/scripts/check-bundle.mjs`

**Produz:** `PageChunk({ children })`: `Suspense` com `Skeleton` e, se o arquivo não carregar, `Banner` de erro.

Ficam no arquivo inicial: board, início, login e retorno do login. Carregam à parte: histórico, painéis das configurações, páginas da equipe, criar equipe, sem permissão e status.

Textos: "Não foi possível carregar a tela." / "Pode ter saído uma versão nova do app. Recarregue a página." / botão "Recarregar".

- [x] Testes do `PageChunk`: mostra o carregando (`role="status"`); com `import()` rejeitado mostra os textos, e o botão recarrega a página; a casca (nav) continua na tela; trocar de rota limpa o erro. Na rota, o foco no título depois de navegar continua funcionando.
- [x] Ver falhar; implementar com `React.lazy` e uma fronteira de erro; ver passar, junto da suíte do web.
- [x] `check-bundle.mjs` falha se algum `.js` passar de 500 kB; ver falhar e separar as bibliotecas em `manualChunks` até passar.
- [x] Commit: `feat(fase 3): divide o JavaScript por rota`.

### Tarefa 5: prazo nos pedidos do front

**Arquivos:** `apps/web/src/lib/api.ts`, `lib/mutations.ts`, `lib/queryClient.ts` e os `__tests__/`; `features/pipeline-notice/usePipelineNotice.ts` e `useTicketReading.ts`

**Produz:** `apiFetch(path, schema, init?: RequestInit & { timeoutMs?: number })`; `ApiError.timedOut: boolean`.

Prazo padrão de 30 s; 100 s nas duas rotas de "Atualizar agora" (o servidor espera até 90 s). Texto para envio sem resposta no prazo: "A resposta demorou demais. Atualize a tela antes de tentar de novo: a alteração pode ter sido feita."

- [x] Testes (relógio falso): estoura em 30 s com `status 0` e `timedOut`; o prazo cobre a leitura do corpo; cancelamento de quem chamou continua saindo como cancelamento; as rotas de atualização esperam 100 s; consulta que estourou não é repetida; envio que estourou mostra o texto acima e invalida as consultas; consulta que estourou mostra o erro de conexão de hoje.
- [x] Ver falhar; implementar (`AbortController` e `setTimeout`, sem `AbortSignal.any`); ver passar.
- [x] Commit: `feat(fase 3): dá prazo aos pedidos do front`.

### Tarefa 6: conferir as imagens de ponta a ponta

**Arquivos:** `scripts/smoke-images.mjs`, `playwright.images.config.ts`, `e2e/images/publicado.spec.ts`, `playwright.config.ts` (`testIgnore: 'images/**'`), `tsconfig.e2e.json`, `package.json` (`smoke:images`), `.github/workflows/ci.yml`, `.github/dependabot.yml` (ecossistema `docker`)

**Consome:** as três imagens. Banco `env_test`, pela mesma trava do e2e.

- [x] O script constrói as imagens, roda a de migração, sobe a API (`NODE_ENV=test`, `AUTH_TEST_MODE=true`, porta 3333) e o front (`-p 5173:8080`), espera os dois `healthcheck`, roda o Playwright e remove os contêineres, também quando falha. Alcança o Supabase local por `host.docker.internal` (`--add-host=host.docker.internal:host-gateway` no Linux).
- [x] O spec registra `securitypolicyviolation` e erros do console, entra com o login de teste, abre um modal, um menu e o seletor, navega para uma tela carregada à parte, recarrega num link direto e exige zero violações. Confere também usuário não root nas três imagens.
- [ ] `pnpm smoke:images` local passa. Teste negativo: sem o `nonce` no `Select`, o spec falha. **Não feito:** faltou disco na máquina local; o `smoke:images` passou no job `images` do CI e o teste negativo não foi rodado.
- [x] Job `images` no CI, com as actions fixadas por SHA.
- [x] Commit: `chore(fase 3): confere as imagens no CI`.

### Tarefa 7: registrar

**Arquivos:** `docs/adr/0010-imagens-de-producao.md`, `docs/operacao/imagens.md`, `docs/design/docs/SCREENS.md`, `docs/backlog/pendencias.md`, `03-compose-de-producao.md`, `fase-3/README.md`, `docs/backlog/README.md`, a spec de infra

- [x] ADR 0010 (front em imagem própria, CSP com nonce, migração à parte) e o guia: construir, variáveis, `-p 5173:8080` para o uso local, e que trocar o domínio exige reconstruir o front.
- [x] Tirar de `pendencias.md` a linha do `PUBLIC_API_URL`.
- [x] Anotar na 03: `TRUST_PROXY=1`; alvo `migrate`; o Caddy da borda põe o HSTS e não sobrescreve a CSP; conferir `cap_drop` com o Caddy sem root; variável opcional vazia no compose. Na 04: conferir na VPS que o IP contado é o do cliente.
- [x] `pnpm gates --all`, revisor, destinos das sugestões, PR `chore(fase 3): cria as imagens de produção da API e do front`. O `gates --all` não rodou inteiro na máquina local (disco); o CI cobriu.
