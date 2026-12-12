# ADR 0009 — GoTrue isolado em vez do Supabase completo

**Estado:** aceita (fase 3, história 01) · **Data:** 2026-12-12 · **Spec:** [infra em VPS](../superpowers/specs/2026-12-01-infra-vps-design.md)

## Contexto

Na VPS, o app precisa de Postgres e de um serviço de login. Do Supabase ele só usa o Auth: o front faz o login com Google por PKCE, e a API valida o token pelo JWKS e consulta a Admin API (ADRs 0002, 0004 e 0005). A dúvida era se o GoTrue (`supabase/auth`), sozinho, atende isso sem mudar o código.

## Decisão

Rodar **só o GoTrue**, ao lado do Postgres da VPS, atrás do Caddy. O teste em `infra/teste-gotrue/` (GoTrue `v2.197.0`, a versão do Supabase local) mostrou que o app funciona sem nenhuma mudança em `apps/` ou `packages/`, só com configuração.

## O que o teste provou

| Exigência | Resultado |
|---|---|
| Chaves ES256, JWKS sob `/auth/v1`, emissor e audiência | Atende, com um proxy que retira o prefixo |
| Admin API e `user_not_found` (ADR 0004) | Atende, com uma chave de serviço gerada por nós |
| API alcançando o login por um endereço diferente do emissor | Atende (`SUPABASE_JWT_ISSUER`) |
| Mesmo Postgres do app | As migrações aplicam sem mudança; todas as tabelas de `public` com RLS; o GoTrue fica no schema `auth` |
| Login com Google, recarregar, segunda conta convidada, troca de conta, sair | Passou |
| Renovação do token (validade de 2 min) | Passou |
| Serviço de login recriado com o app aberto | Sessões continuam: as chaves ficam fora do contêiner |
| Conta apagada no GoTrue e criada de novo | Membro religado pelo e-mail verificado, mesmo usuário do app |

## O que a produção precisa configurar

- **Prefixo:** o GoTrue atende na raiz. O Caddy retira o `/auth/v1`, no endereço público e numa porta **interna**, sem publicar, por onde a API chega: `SUPABASE_URL=http://caddy:8000` e `SUPABASE_JWT_ISSUER` com o endereço público.
- **Banco, antes de o GoTrue subir:** papel `supabase_auth_admin`, schema `auth` e `search_path` do papel (`infra/teste-gotrue/01-auth.sql`).
- **Chaves:** um JWK privado ES256 em `GOTRUE_JWT_KEYS`; `GOTRUE_JWT_SECRET` é obrigatório mesmo sem uso de HS256.
- **Chave de serviço:** não há `sb_secret_…`. `SUPABASE_SECRET_KEY` é um JWT `role: service_role` assinado com a chave acima, com validade (`infra/teste-gotrue/chaves.mjs` gera).
- **Chave publicável:** o GoTrue a ignora; `VITE_SUPABASE_PUBLISHABLE_KEY` só precisa não estar vazia.
- **CORS:** `GOTRUE_CORS_ALLOWED_HEADERS=apikey`, que o `supabase-js` envia.
- **Entradas:** e-mail/senha e telefone desligados (`GOTRUE_EXTERNAL_EMAIL_ENABLED=false`, `GOTRUE_EXTERNAL_PHONE_ENABLED=false`). O **cadastro continua ligado**: `GOTRUE_DISABLE_SIGNUP` barraria o primeiro login de um convidado. Quem não tem convite é barrado pela API.

## Alternativas

- **Supabase Cloud só para o login:** menos manutenção, mas continua dependendo do serviço e dos limites gratuitos. Era a saída se o teste falhasse.
- **Supabase completo na VPS:** traz o proxy, as chaves e a preparação do banco prontos, com muitas peças que o app não usa.
- **Login próprio:** reescreve os ADRs 0004 e 0005, os testes e a segurança. Projeto à parte.
- **API usando o endereço público do login, ou mudando o código para falar na raiz:** descartados em favor do proxy interno (decisão do usuário, 2026-12-12).

## Riscos e limites

- **Operar o login é nosso:** atualizar o GoTrue (que roda migrações no banco ao subir), guardar e trocar chaves.
- **A chave de serviço vence.** Vencida, membros continuam entrando (a API só usa o JWKS), mas o primeiro acesso de alguém e a religação falham com erro interno. A produção precisa da data anotada e de um passo de troca.
- **Trocar a chave de assinatura** invalida os tokens em uso e a chave de serviço junto.
- O GoTrue responde CORS com `*` e não deixa restringir a origem. O login não usa cookie, então outro site não age em nome de ninguém; se quisermos restringir, é no Caddy.
- O `v2.197.0` avisa que `GOTRUE_JWT_DEFAULT_GROUP_NAME` será removida: conferir a claim `role` ao atualizar (a API não a usa).
- O teste não cobriu TLS, domínio real nem o Google de produção: histórias 03 e 04.
