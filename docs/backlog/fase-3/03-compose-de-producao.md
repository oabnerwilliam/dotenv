# 03 — Compose de produção, Caddy e migração

**Estado:** a planejar · **Branch:** `chore/f3-03-compose-de-producao` · **Depende de:** 01 e 02 · **Spec:** infra em VPS, "Desenho" itens 1 a 4 e 10 · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero subir tudo (proxy, front, API, login, banco e migração) com um só `docker compose up`, rodando na minha máquina com um domínio de teste, para chegar à VPS com a montagem já provada.

## Direção

```
Internet ── 443 ─► Caddy (TLS automático)
                    ├─ seudominio.example       → arquivos estáticos do front
                    ├─ api.seudominio.example   → api:3333
                    └─ auth.seudominio.example/auth/v1/* → auth:9999 (prefixo retirado)

Rede interna do Docker (sem portas publicadas): api ─► db:5432, api ─► caddy:8000 ─► auth:9999, auth ─► db:5432
Volumes: dados do Postgres e dados do Caddy (certificados).
```

- **Serviços:** `caddy`, `web` (só gera os arquivos estáticos, ou eles vêm numa imagem do Caddy), `api`, `auth` (GoTrue), `db` (Postgres) e um job único `migrate` (`prisma migrate deploy`) que roda antes da API.
- **Login (GoTrue):** `API_EXTERNAL_URL=https://auth.seudominio.example/auth/v1`, Google por `GOTRUE_EXTERNAL_GOOGLE_*` (redirect `https://auth.seudominio.example/auth/v1/callback`), `GOTRUE_SITE_URL` e lista de redirecionamentos com o endereço do front, chaves ES256 em `GOTRUE_JWT_KEYS`, métodos válidos incluindo ES256.
- **Emissor do token:** o GoTrue atende na raiz, então o Caddy retira o `/auth/v1` também numa porta interna não publicada; a API usa `SUPABASE_URL=http://caddy:8000` e `SUPABASE_JWT_ISSUER=https://auth.seudominio.example/auth/v1` (provado na 01).
- **Ponto de partida:** `infra/teste-gotrue/` (compose, `Caddyfile`, `01-auth.sql`, gerador de chaves e conferência) e o [ADR 0009](../../adr/0009-gotrue-isolado.md), com as variáveis obrigatórias. Esta história apaga a pasta do teste, **depois de levar para a montagem de produção** o `01-auth.sql` e o gerador de chaves (com os testes, que hoje não rodam no `pnpm test` nem no CI) e de atualizar os caminhos no ADR.
- **Banco:** um Postgres, dois donos lógicos (schema `public` do app; schema `auth` do GoTrue, com o próprio papel). Nenhuma porta publicada.
- **Máquina local:** domínio de teste via `localhost` ou arquivo `hosts`. Um compose de desenvolvimento para testar as imagens é bem-vindo, mas **não substitui** `pnpm db:start` nem os portões atuais.
- **Segredos** só em arquivos `.env` fora do git e em `.env.example` sem valor real; nunca em imagem nem em `VITE_*`.

## A ver no planejamento

- Nomes dos arquivos de compose (base, produção e desenvolvimento), de volumes e de redes; formato do `Caddyfile`; política de rotação de logs (a spec deixa para quem constrói).
- Limite de requisições na borda e por token de ingestão (pendência da história 05 da fase 2): o token vazado apaga o histórico de avisos e sobe a `version` do ambiente; ver se o Caddy ou a API segura isso e mover a pendência para cá.
- Ordem de subida (`db` saudável antes de `auth` e `migrate`; `migrate` concluído antes da `api`) e o que acontece se o `migrate` falhar.
- CORS: `WEB_ORIGIN` com o domínio do front (já coberto), e o Google só aceitando `https` com domínio real: como testar o login completo localmente sem domínio real.
- O cadastro do GoTrue fica ligado (desligado, barra o convidado); e-mail/senha e telefone desligados.
- A conferência automática do teste (`conferir.mjs`) vale como verificação da montagem: decidir se passa para cá.
- O GoTrue responde CORS com `*`: restringir a origem no Caddy ou aceitar (ADR 0009).
- O gerador precisa reemitir **só a chave de serviço** com a chave de assinatura atual e mostrar a validade: hoje só gera tudo de uma vez, o que derrubaria sessões e trocaria a senha do banco (revisão da 01).
- Bloquear `/auth/v1/admin/*` no endereço público do Caddy: só a API usa, pela porta interna (revisão da 01).
- Definir `GOTRUE_RATE_LIMIT_HEADER` com o cabeçalho que o Caddy preenche: sem ela o GoTrue não limita por IP (revisão da 01).
- Se `conferir.mjs` vier para cá, falta provar que um `redirect_to` fora da lista é ignorado: o GoTrue cai no `SITE_URL` sem erro (revisão da 01).
- Estratégia de rollback das migrações: só para frente, como hoje.
- **Vindo da 02** ([ADR 0010](../../adr/0010-imagens-de-producao.md), [guia das imagens](../../operacao/imagens.md)):
  - A API atrás do Caddy precisa de `TRUST_PROXY=1` e `PUBLIC_API_URL`; o serviço `migrate` usa o alvo `migrate` do Dockerfile da API.
  - O front é o serviço `web` (porta 8080, só http). O Caddy da borda põe o `Strict-Transport-Security` e **não sobrescreve** a `Content-Security-Policy` nem guarda o `index.html`.
  - O Caddy do front roda sem root; o binário oficial tem capacidade de abrir porta baixa, então `cap_drop: [ALL]` pode impedir a partida: testar ao endurecer os contêineres.
  - Variável opcional **vazia** no compose não é o mesmo que ausente (`PUBLIC_API_URL=` falha na validação; `TRUST_PROXY=` vira 0).
- Rota inexistente (404) e corpo recusado (400 e 413) não contam no limite de requisições da API (herança da antiga 12): ver junto do limite na borda.
