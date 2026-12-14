# Imagens de produção

Três imagens, construídas com a raiz do repositório como contexto. A decisão está no [ADR 0010](../adr/0010-imagens-de-producao.md). O compose que junta tudo está no [guia da montagem de produção](producao-local.md).

| Imagem | Construir | O que faz |
|---|---|---|
| API | `docker build -f apps/api/Dockerfile -t env-api .` | a API, na porta `PORT` (padrão 3333) |
| Migração | `docker build -f apps/api/Dockerfile --target migrate -t env-migrate .` | `prisma migrate deploy` e encerra |
| Front | ver abaixo | arquivos estáticos e um Caddy, na porta 8080 |

```sh
docker build -f apps/web/Dockerfile -t env-web \
  --build-arg VITE_API_URL=https://api.seudominio.example \
  --build-arg VITE_SUPABASE_URL=https://auth.seudominio.example \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=<chave publicável> .
```

Os três `VITE_*` entram no JavaScript e na CSP: **trocar o domínio exige reconstruir**. Nenhum deles é segredo, e segredo nenhum pode ser passado como `--build-arg`, porque fica no histórico da imagem.

## No GHCR

O workflow **Build**, pelo botão, envia as três como `ghcr.io/oabnerwilliam/dotenv-{api,migrate,web}:<commit>`, em pacotes privados ([ADR 0011](../adr/0011-deploy-por-botao.md)). Como publicar e voltar versão está no [guia da VPS](vps.md#deploy-pelo-github).

## Variáveis da API

As de [`apps/api/.env.example`](../../apps/api/.env.example), passadas na hora de rodar. A imagem já vem com `NODE_ENV=production`, e com ele:

- `PUBLIC_API_URL` é obrigatória;
- ela e `WEB_ORIGIN` precisam de `https` (`http` só em `localhost`, `127.0.0.1` ou `::1`);
- atrás de um proxy, `TRUST_PROXY=1`. Sem isso o limite de requisições por IP vira um só para todo mundo. Sem proxy, deixe 0: o `X-Forwarded-For` é inventável.

A imagem de migração só precisa de `DATABASE_URL`.

## Saúde

- **API:** saudável só com o banco respondendo (`/health` com `database: up`).
- **Front:** saudável quando o Caddy responde.

## Conferir no computador

```sh
pnpm db:start
pnpm smoke:images
```

Constrói as três imagens, sobe-as contra o Supabase local e o banco `env_test` e roda o Playwright no app publicado, acusando qualquer violação da CSP. As portas 3333 e 5173 precisam estar livres. O CI roda o mesmo no job `images`.

A construção do zero ocupa vários gigabytes e bastante memória: com o disco quase cheio, o motor do Docker cai no meio. `docker builder prune` libera o cache de construção.

Para usar o front em Docker no dia a dia, mapeie a porta de sempre: `docker run -p 5173:8080 env-web`.
