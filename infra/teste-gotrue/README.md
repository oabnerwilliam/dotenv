# Teste do GoTrue isolado

Montagem **descartável** da [história 01 da fase 3](../../docs/backlog/fase-3/01-teste-do-gotrue.md): Postgres, GoTrue e um Caddy que retira o `/auth/v1`. A decisão que ela provou está no [ADR 0009](../../docs/adr/0009-gotrue-isolado.md). A história 03 parte destes arquivos e apaga a pasta.

```
navegador ─► 127.0.0.1:54321 (Caddy) ─► auth:9999 (GoTrue) ─► db:5432
API local ─► localhost:54321 (mesmo Caddy)          banco do app: 127.0.0.1:55432
```

## Antes

- Docker Desktop ligado e Supabase local **parado** (`pnpm db:stop`): a porta 54321 é a mesma, de propósito, para o cliente do Google de desenvolvimento servir sem mudança.
- `.env` da raiz com as credenciais do Google ([guia](../../docs/operacao/google-oauth.md)).

Os comandos rodam na raiz do repositório.

## Subir e conferir

```powershell
node infra/teste-gotrue/chaves.mjs
docker compose -f infra/teste-gotrue/compose.yml --env-file .env --env-file infra/teste-gotrue/.env up -d --wait
node infra/teste-gotrue/conferir.mjs
docker compose -f infra/teste-gotrue/compose.yml --env-file .env --env-file infra/teste-gotrue/.env run --rm conferir
```

O último repete a conferência de dentro da rede do Docker.

## Usar o app

```powershell
node infra/teste-gotrue/rodar.mjs pnpm --filter @env/api exec prisma migrate deploy
node infra/teste-gotrue/rodar.mjs pnpm dev
```

Abra <http://localhost:5173>. O banco é novo: entre com o `OWNER_EMAIL` e crie a equipe.

Comandos úteis durante o roteiro (acrescente os dois `--env-file` de cima a cada `docker compose`):

| Para | Comando |
|---|---|
| Ver o log do login | `docker compose -f infra/teste-gotrue/compose.yml … logs -f auth` |
| Tokens de 2 minutos | `$env:JWT_EXP=120; docker compose … up -d --wait auth` |
| Reiniciar o GoTrue | `docker compose … restart auth` |
| Apagar uma conta | `node infra/teste-gotrue/conferir.mjs apagar pessoa@acme.example` |

## Desmontar

```powershell
docker compose -f infra/teste-gotrue/compose.yml --env-file .env --env-file infra/teste-gotrue/.env down -v
pnpm db:start
```

`down -v` apaga só o volume deste teste. Os dados do Supabase local ficam. Para gerar segredos novos, apague também `infra/teste-gotrue/.env`.
