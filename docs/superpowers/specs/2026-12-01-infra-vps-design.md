# Hospedagem em VPS com Docker: design

Data: 2026-12-01. Estado: **no ar** (histórias 01 a 06 e 08 concluídas em 2026-12-17; a 07, deploy sem queda, não tem prazo). Desde 2026-12-11 as seis histórias estão registradas como esqueletos em [`docs/backlog/fase-3/`](../../backlog/fase-3/README.md) (**fase 3**).

## Quando executar

**Em 2026-12-12 o usuário puxou a fase 3** e pausou a fase 2 e a navegação: quer o app em produção, com as próximas funcionalidades já saindo por lá. O registro abaixo é o anterior a essa decisão.

O usuário quer fazer isto **depois da fase 2**. Registro do que isso implica, para decidir de novo quando chegar a hora:

- Só a história 03 da fase 2 (aviso do pipeline) **exige** URL pública: o CI de quem usa o produto chama a nossa API de fora. Os adaptadores GitHub e Jira (04 e 05) funcionam por consulta periódica, que sai do servidor, e o webhook é opcional. O agendador com mais de uma instância pode ser testado local, com dois processos da API no mesmo Postgres.
- Executar antes da 03 permite testar o aviso do pipeline de ponta a ponta. Executar só depois da fase 2 deixa essa ponta (e o webhook real) testada apenas com exemplos e túnel.
- As histórias 09, 10, 11 e 12 da fase 1 ainda estão pendentes segundo a spec da fase 2 (§10). Esta spec substitui a parte de hospedagem da 12.

## Intenção

O plano original da fase 1 (história 12) era front no Cloudflare Pages, API no Render ou Railway e banco no Supabase. O usuário decidiu **hospedar tudo numa VPS própria, com Docker**. O objetivo principal é **aprender infra**; também pesam o custo previsível e não depender dos limites gratuitos de um serviço terceiro.

Esta spec substitui a parte de hospedagem da história 12 da fase 1 (spec da fase 1, "Último passo da fase"). Os PRs #24 (`SUPABASE_JWT_ISSUER`) e #25 (Docker) já estão na `main` e são o ponto de partida.

## Estado atual (o que a análise do código mostrou)

- **Banco:** Postgres genérico. Prisma com `provider = "postgresql"`, migrações em SQL puro, API conectando por `DATABASE_URL`. A migração de RLS já pula os papéis `anon` e `authenticated` quando não existem (`pg_roles`). Trocar de host é trocar a URL e rodar `prisma migrate deploy`.
- **Login: totalmente no Supabase Auth.**
  - Front: `supabase-js`, Google por PKCE, uma sessão por conta (`storageKey`, ADR 0005).
  - API: valida o JWT pelo JWKS em `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` (só ES256/RS256, emissor `${SUPABASE_URL}/auth/v1`, audiência `authenticated`) e consulta a Admin API (`getUserById`) para o e-mail verificado e para saber se a conta ainda existe (ADRs 0002 e 0004).
  - Banco: `users.supabase_id`.
- **Desenvolvimento e testes:** usam o Supabase local (CLI). Isso não muda.
- **PR #24:** `SUPABASE_JWT_ISSUER` opcional, para a API alcançar o Auth por um endereço (rede interna do Docker) e aceitar tokens emitidos com outro (o público).
- **PR #25:** Dockerfiles de API e front, feitos "para brincar". Problemas conhecidos: `EXPOSE 3000` com `PORT` padrão 3333; imagens de um estágio só, com devDependencies; front servido por `vite preview`; nenhum passo de migração; sem compose.

## Objetivos

- Rodar o app em produção numa VPS (4 GB ou mais), com Docker Compose, TLS automático e domínio próprio.
- **Nenhuma mudança de comportamento do produto** e, em princípio, nenhuma mudança de código além de configuração e Dockerfiles.
- Aprender na prática: Docker multi-estágio, Compose, proxy reverso com TLS, DNS, segredos, backup e restauração do Postgres, deploy repetível, endurecimento básico da VPS.
- Deploy e rollback reproduzíveis por comando, documentados em `docs/operacao/`.

## Fora de escopo

- Trocar o Supabase Auth por login próprio (opção C). Fica como projeto futuro, com spec própria; nada aqui a impede.
- Supabase completo (Studio, Realtime, Storage, PostgREST) e a Data API. O app não os usa.
- Alta disponibilidade, vários servidores, Kubernetes, CDN.
- Monitoramento sofisticado (métricas, alertas). Só logs do Docker e um verificador externo simples de disponibilidade, se o usuário quiser.
- Landing page pública (o apex fica com o app por enquanto; ver "Endereços").

## Anti-objetivos

- Banco exposto na internet, ou segredo em imagem, no git ou em `VITE_*`.
- Subir produção com `AUTH_TEST_MODE=true`. (A API já se recusa se `NODE_ENV` não for `test`.)
- Perder dados por falta de backup testado.

## Restrições

- Repositório **público**: nenhum domínio real, IP, segredo ou `.env` no git. Documentação usa `seudominio.example`.
- Google só aceita redirecionamento `https` com domínio real. O usuário comprará o domínio junto com a VPS (**passo dele, antes do deploy**).
- `VITE_*` entram no build do front: trocar o domínio exige reconstruir a imagem.
- Regras do `CLAUDE.md`: portões verdes, PR por história, revisor no fim.

## Abordagens consideradas

**Login (decidido pelo usuário: B enxuta):**

| Opção | Resumo | Por que sim / não |
|---|---|---|
| A. Supabase Cloud só para o login | Banco e app na VPS | Menos manutenção, mas continua dependendo do serviço e de limites gratuitos. |
| **B enxuta (escolhida)** | Só o GoTrue (`supabase/auth`) ao lado do Postgres da VPS | Zero mudança de código, ensina infra, sem dependência externa. O custo é operar o login (atualizar, segredos, chaves). |
| B completa | Supabase self-hosted inteiro | Muitas peças sem uso. |
| C. Login próprio | Reescrever login e sessões | Reescreve ADRs 0004 e 0005, testes e segurança. Projeto à parte. |

**Endereços (decidido pelo usuário: X):**

- **X (escolhida):** `seudominio.example` (front), `api.seudominio.example` (API), `auth.seudominio.example` (GoTrue). Três certificados do Caddy; CORS já coberto por `WEB_ORIGIN`.
- Y (descartada): um domínio com caminhos `/api` e `/auth/v1`. Menos peças, mas ensina menos e mistura a futura landing com o app.

## Desenho

```
Internet ── 443 ─► Caddy (TLS automático)
                    ├─ seudominio.example       → web:8080 (arquivos estáticos do front)
                    ├─ api.seudominio.example   → api:3333
                    └─ auth.seudominio.example/auth/v1/* → auth:9999 (prefixo retirado)

Rede interna do Docker (sem portas publicadas): api ─► db:5432, api ─► caddy:8000 ─► auth:9999, auth ─► db:5432
Volumes: dados do Postgres e dados do Caddy (certificados). Backups: fora da VPS.
```

Pontos de desenho:

1. **Serviços do Compose:** `caddy`, `web` (imagem própria com os arquivos estáticos, um Caddy pequeno e a CSP, [ADR 0010](../../adr/0010-imagens-de-producao.md)), `api`, `auth` (GoTrue), `db` (Postgres), mais um job único `migrate` (`prisma migrate deploy`) que roda antes da API.
2. **Login (GoTrue):** `API_EXTERNAL_URL=https://auth.seudominio.example/auth/v1`, Google por `GOTRUE_EXTERNAL_GOOGLE_*` (redirect `https://auth.seudominio.example/auth/v1/callback`), `GOTRUE_SITE_URL` e lista de redirecionamentos com o endereço do front, chaves ES256 em `GOTRUE_JWT_KEYS`, métodos válidos incluindo ES256. O cadastro livre fica **ligado**: desligado, o GoTrue recusa o primeiro login de um convidado (o acesso é controlado por convite na API). Desligam-se e-mail/senha e telefone. CORS precisa de `GOTRUE_CORS_ALLOWED_HEADERS=apikey`, e a `SUPABASE_SECRET_KEY` é um JWT `service_role` gerado por nós ([ADR 0009](../../adr/0009-gotrue-isolado.md)).
3. **Emissor do token:** o GoTrue atende na raiz, então o Caddy retira o `/auth/v1` também numa porta interna, não publicada, por onde a API chega (`SUPABASE_URL=http://caddy:8000`). A API aceita o emissor público por `SUPABASE_JWT_ISSUER=https://auth.seudominio.example/auth/v1`. Provado na história 1.
4. **Banco:** um Postgres, dois donos lógicos. O app usa o schema `public`; o GoTrue usa o schema `auth`, com o papel `supabase_auth_admin`, criados antes de ele subir. A API conecta como dona das tabelas, como hoje (RLS ligado, sem políticas).
5. **Dockerfiles reescritos** (a base é o PR #25): multi-estágio, só dependências de produção na imagem final, usuário sem privilégio, `EXPOSE` e `PORT` coerentes, `HEALTHCHECK`. O front deixa de usar `vite preview`.
6. **API atrás de proxy:** conferir o limite de requisições por IP e o IP real do cliente (`trust proxy`). Hoje não há configuração disso no `main.ts`; sem ela todo mundo parece vir do IP do proxy.
7. **Deploy:** o plano é construir as imagens no GitHub Actions, publicar no GHCR e a VPS apenas baixar e subir (`docker compose pull && up -d`). Decisão final do construtor, com a alternativa de construir na VPS no começo.
8. **VPS:** usuário sem root, SSH só por chave, firewall liberando 22, 80 e 443, atualizações automáticas de segurança.
9. **Backup:** `pg_dump` agendado e copiado para fora da VPS, com **restauração testada** antes de dar a produção como pronta.
10. **Desenvolvimento local** continua com `pnpm db:start` (Supabase CLI) e os portões atuais. Um `compose` de desenvolvimento para testar as imagens localmente é bem-vindo, mas não substitui isso.

## Histórias previstas (ordem)

1. **Teste descartável do GoTrue isolado:** Postgres + GoTrue + chaves ES256 + Google, e a API local validando um token real. Resultado vira o ADR "GoTrue isolado em vez do Supabase completo". Se falhar, volta-se à decisão A ou B completa.
2. **Dockerfiles de produção** (retomando o PR #25) e correção do `trust proxy`.
3. **Compose de produção + Caddy + migração**, rodando em máquina local com domínio de teste (`localhost`/hosts).
4. **Preparar a VPS e publicar:** DNS, endurecimento, segredos, primeiro deploy, Google em produção.
5. **Pipeline de imagens (GitHub Actions → GHCR) e roteiro de deploy e rollback.**
6. **Backup e restauração testada;** documento de operação em `docs/operacao/`.

Os PRs #24 (`SUPABASE_JWT_ISSUER`) e #25 (Docker) **já foram mergeados na `main` em 2026-12-01**, para o usuário poder subir o app em Docker local enquanto a infra não é feita. Ficam como pontos de partida, não como solução final: o `SUPABASE_JWT_ISSUER` continua necessário (a API chega ao GoTrue por `http://caddy:8000` e aceita o emissor público; provado na história 1), e os Dockerfiles são reescritos na história 2.

## Decisões em aberto

- ~~Se o GoTrue isolado cumpre o que a API exige~~: **cumpre**, provado na história 1 ([ADR 0009](../../adr/0009-gotrue-isolado.md)).
- ~~Registro e backup externo: onde guardar os dumps~~: **armazenamento de objetos** (B2 ou R2), cifrados com chave pública antes de sair, um por dia, 14 dias + 8 semanas (decidido pelo usuário em 2026-12-15; [ADR 0012](../../adr/0012-backup-cifrado-para-fora-da-vps.md)).
- Construir imagens no CI ou na VPS (item 7): decide o construtor, com a recomendação acima.

## Fica para quem constrói

Versões exatas das imagens, nomes de volumes e redes, formato do `Caddyfile`, política de rotação de logs, estratégia de rollback das migrações (só para frente, como hoje), nomes dos arquivos de compose.
