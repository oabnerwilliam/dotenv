# Fase 3 — hospedagem em VPS com Docker

Spec: [2026-12-01-infra-vps-design.md](../../superpowers/specs/2026-12-01-infra-vps-design.md) (planejada em 2026-12-01; histórias registradas em 2026-12-11).

Esta fase **substitui a história 12 da fase 1** (Publicação) e leva o app para uma VPS própria, com Docker Compose, TLS automático e domínio próprio. O objetivo principal é **aprender infra**; também pesam o custo previsível e não depender dos limites gratuitos de um serviço terceiro. Não muda o comportamento do produto.

A numeração recomeça em 01 nesta pasta. Branch `chore/f3-NN-slug` (ou `feat/f3-NN-slug`, `fix/`, `docs/`) e PR `chore(fase 3): …` (ou `feat(fase 3): …`), como manda o `CLAUDE.md` ("Git e GitHub"): a maioria destas histórias não muda o produto, então o tipo é `chore`. O título do PR vira o assunto do squash.

As histórias até a 06 e a 08 têm plano; a 07 tem só um **esqueleto de planejamento** (ver o [README do backlog](../README.md)), e o plano é escrito quando chegar a vez.

## Quando executar

**Agora.** Em 2026-12-12 o usuário puxou a fase 3 e pausou a fase 2 e a navegação. Antes, o plano era fazê-la depois da fase 2; o que a ordem implicava está na seção "Quando executar" da spec: só o aviso do pipeline (a spec o chama de "história 03"; hoje é a [05 da fase 2](../fase-2/05-aviso-do-pipeline.md), concluída) exige URL pública, porque o CI de quem usa o produto chama a nossa API de fora. Ele e o webhook real só serão testados de ponta a ponta depois da publicação.

## Ordem das histórias

Sequenciais: cada PR depende do anterior. A 07 é a exceção: depende só da 05 e não tem prazo.

| Ordem | História | Estado |
|---|---|---|
| 1 | [01 Teste descartável do GoTrue isolado](01-teste-do-gotrue.md) | concluída |
| 2 | [02 Dockerfiles de produção e `trust proxy`](02-dockerfiles-de-producao.md) | concluída |
| 3 | [03 Compose de produção, Caddy e migração](03-compose-de-producao.md) | concluída |
| 4 | [04 Preparar a VPS e primeiro deploy](04-vps-e-primeiro-deploy.md) | concluída |
| 5 | [05 Pipeline de imagens, deploy e rollback](05-pipeline-de-imagens.md) | concluída |
| 6 | [06 Backup, restauração testada e operação](06-backup-e-operacao.md) | concluída |
| — | [07 Deploy sem queda](07-deploy-sem-queda.md) | a planejar |
| — | [08 Páginas públicas: sobre, privacidade e termos](08-paginas-publicas.md) | concluída |
| — | [09 Landing page no `/`](09-landing-page.md) | concluída |
| — | [10 Homologação na mesma VPS](10-homologacao.md) (depende da 05) | a implementar |

A 01 era um **portão de risco** e passou: o GoTrue isolado cumpre o que a API exige ([ADR 0009](../../adr/0009-gotrue-isolado.md)).

## Decisões já tomadas (resumo; o detalhe está na spec)

- **Login:** opção B enxuta, só o GoTrue (`supabase/auth`) ao lado do Postgres da VPS.
- **Endereços:** `seudominio.example` (front), `api.seudominio.example` (API) e `auth.seudominio.example` (GoTrue), três certificados do Caddy.
- **Desenvolvimento e testes** continuam com o Supabase local (`pnpm db:start`); nada muda nos portões.
- **Repositório público:** nenhum domínio real, IP, segredo ou `.env` no git. A documentação usa `seudominio.example`.

## Passos do usuário (nenhum pode ser feito pela sessão)

- Contratar a VPS (4 GB ou mais), antes da história 04. O domínio o usuário já tem (2026-12-12).
- Criar as credenciais do Google de produção e cadastrar os segredos na VPS.
- Criar o balde (Backblaze B2 ou Cloudflare R2) e a chave de acesso, e gerar o par de chaves do backup (história 06; decidido em 2026-12-15).

A regra "parar e perguntar" do `CLAUDE.md` vale para as histórias 04 a 06: falta conta, segredo ou domínio que só o usuário providencia, e há ação irreversível (DNS, firewall, dados de produção).

## Pendências que tocam esta fase

Estão em [`../pendencias.md`](../pendencias.md), com destino "histórias da infra em VPS". Quando uma história entrar em planejamento, mover para ela o que toca nos arquivos dela e tirar a linha de lá:

- `PUBLIC_API_URL` obrigatória em produção, com `https`, e `trust proxy` (história 05 da fase 2) → feito na [02](02-dockerfiles-de-producao.md); a [04](04-vps-e-primeiro-deploy.md) confere na VPS.
- Limite de requisições por token de ingestão e na borda (história 05 da fase 2) → [chore 14](../chore/14-limite-por-token-de-ingestao.md), fora desta fase (2026-12-12).
- 409 `CONFLICT` do aviso do pipeline (história 10 da fase 2) → o guia [operacao.md](../../operacao/operacao.md) diz que pede nova tentativa; a action não repete o 409, e isso ficou em `pendencias.md` (06, 2026-12-15).
- Webhooks do GitHub e do gerenciador de tarefas (história 07 da fase 2): exigem endereço público; entram **depois** destas seis, com a infra pronta.
- Riscos e pendências herdados da antiga [12 da fase 1](../fase-1/12-publicacao.md) (URLs de retorno, login por e-mail e senha desligado, conferência do projeto certo): consultar essa lista no planejamento da 04. A CSP, a divisão do pacote por rota e o prazo nas requisições do front entraram na [02](02-dockerfiles-de-producao.md).
