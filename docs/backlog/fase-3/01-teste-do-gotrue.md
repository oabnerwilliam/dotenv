# 01 — Teste descartável do GoTrue isolado

**Estado:** a planejar · **Branch:** `chore/f3-01-teste-do-gotrue` · **Depende de:** nada (primeira da fase; roda no computador do usuário, sem VPS) · **Spec:** infra em VPS, "Desenho" itens 2 a 4 e "Decisões em aberto" · **ADR:** a escrever ("GoTrue isolado em vez do Supabase completo") · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero provar que o GoTrue sozinho (sem o Supabase completo) atende o que a API e o front exigem do login, para decidir com evidência se a hospedagem própria do login é viável antes de construir a infra em cima dela.

## Direção

- Montagem descartável com **Postgres + GoTrue** (`supabase/auth`), chaves **ES256** e login pelo Google, e a **API local** validando um token real emitido por ele. Nada disto vai para produção como está.
- Resultado: o **ADR** "GoTrue isolado em vez do Supabase completo". Se falhar, volta-se à decisão A (Supabase Cloud só para o login) ou B completa, e esta fase é reescrita (a spec registra as opções).
- O que a API exige e precisa ser confirmado (spec, "Estado atual" e itens 2 a 4 do desenho):
  - JWKS em `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, **só ES256/RS256**, emissor `${SUPABASE_URL}/auth/v1`, audiência `authenticated`;
  - Admin API (`getUserById`) com a chave secreta, para o e-mail verificado e para saber se a conta ainda existe (ADRs 0002 e 0004);
  - o GoTrue respondendo também sob `/auth/v1` na rede interna do Docker;
  - o que o GoTrue exige criar antes no banco (schema `auth` e papel próprio) e se convive com o schema `public` do app e com o RLS ligado sem políticas;
  - login do front com Google por PKCE, uma sessão por conta (`storageKey`, ADR 0005) e a lista de redirecionamentos;
  - cadastro livre desligado, se o GoTrue permitir sem quebrar o fluxo (o acesso já é controlado por convite na API).
- Como o ponto de partida do emissor (PR #24): a API pode falar com o GoTrue por `http://auth:9999` e aceitar o emissor público por `SUPABASE_JWT_ISSUER`.

## A ver no planejamento

- Onde mora a montagem descartável (pasta fora de `apps/`, ou só no ADR com os comandos?) e se algo dela vira base do compose da história 03.
- Como testar o Google sem domínio ainda: `localhost` aceita `http`, mas as credenciais de produção só existem na 04. Provavelmente reaproveitar o cliente OAuth de desenvolvimento ([`docs/operacao/google-oauth.md`](../../operacao/google-oauth.md)).
- Versão do GoTrue a fixar, e como o `getUserById` e o JWKS se comportam nela.
- O que acontece com `users.supabase_id` quando o GoTrue novo emite ids novos (hoje não há dados reais em produção, então não há migração de contas).
- Critério de "passou": o roteiro mínimo de login (entrar, API aceitar o token, conta apagada ser reconhecida) com evidência no ADR.
