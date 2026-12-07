# 05 — Aviso do pipeline

**Estado:** concluída · **Depende de:** 03 · **Spec:** fase 2, §5.3 (aviso do pipeline), §7 (Configurações > Aviso do pipeline), §11 (aviso forjado), fase 1 §12 · **Tela:** nova (painel "Aviso do pipeline" em Configurações)

Como admin de um projeto, quero um endereço e uma chave para o pipeline da minha empresa avisar o .env a cada deploy, para o .env passar a saber, sem digitação, qual branch de qual serviço foi para qual ambiente.

## O que a história faz

O sistema de publicação da empresa (o pipeline) chama, no fim do deploy, `POST /ingest/deploys` com o ambiente (como o pipeline o chama), o serviço, a branch e, se quiser, o commit e a hora. A chamada leva uma chave própria do projeto (**token de ingestão**). O .env guarda cada aviso como uma **observação de deploy**, tenta ligá-la a um ambiente e a um serviço cadastrados e mostra os últimos avisos na tela do projeto.

## Decisões do usuário

1. (2026-12-06) **Só guardar e mostrar.** O aviso não muda o board: aplicar branches e datas ao ambiente, o status automático e o Restaurar entram nas histórias de regras e de sync, depois das histórias 09, 10 e 11 da fase 1 (spec fase 2, §10). Assim nenhuma automação mexe num ambiente sem rastro no histórico.

## Decisões técnicas (sessão autônoma, registradas no PR)

- **Token:** `envp_` + 32 bytes aleatórios em base64url. O banco guarda só o SHA-256 (o token já tem 256 bits de entropia, então não precisa de hash lento) e um prefixo de 8 caracteres para o admin reconhecê-lo. Um token por projeto: gerar de novo troca o anterior, que deixa de valer na hora. O valor aparece **uma única vez**, na resposta que o gerou. A busca é pelo hash (índice único), então nenhum segredo é comparado em código.
- **Rota pública sem sessão** (`@Public()`): a autenticação é o token. Token ausente, malformado, desconhecido ou de projeto arquivado dá a mesma resposta `UNAUTHENTICATED`.
- **Só escreve observações.** O token não lê nada do projeto.
- **Casamento ("regras de detecção")**: o ambiente é o ativo do projeto cujo `pipelineEnvironment` (ou, se vazio, o `name`) é igual ao enviado, sem diferenciar maiúsculas; o serviço é o do projeto cujo `name` ou `repositoryExternalId` é igual. Zero ou mais de um resultado = **sem correspondência** (nunca se adivinha). Aviso sem correspondência é aceito e guardado, para não quebrar o pipeline da empresa; a tela mostra "sem correspondência".
- **Duplicata**: a mesma chamada repetida vale uma observação só (chave = projeto, ambiente, serviço, branch, commit e hora; sem hora enviada, usa-se o minuto do recebimento). Repetir devolve 202 igual.
- **Limites**: texto de ambiente e serviço até 100 caracteres, branch até 255, commit hexadecimal de 7 a 64; corpo máximo do Express (100 kb); limite de requisições por IP já global; **no máximo 500 observações por projeto** (as mais antigas saem), para um token vazado não encher o banco.
- **Trechos por plataforma moram em `apps/api/src/adapters/`** e a API os serve na tela. Motivo: a varredura de neutralidade proíbe nome de marca no `web`, no `shared` e em `docs/design`. O endereço da API nos trechos vem de `PUBLIC_API_URL` (opcional); sem ela usa o endereço da própria requisição. Os trechos nunca contêm o token: citam o segredo `ENV_INGEST_TOKEN` do pipeline.
- **HMAC do corpo** (opcional na spec): fora, YAGNI.

## Critérios de aceite

- [x] Admin gera o token do projeto; o valor aparece uma vez e some ao recarregar (só o prefixo fica).
- [x] Regenerar invalida o token anterior na hora.
- [x] Membro vê o estado e os últimos avisos, mas não gera token.
- [x] `POST /ingest/deploys` com token válido grava a observação e responde 202 com `{ id, environmentMatched, serviceMatched }`.
- [x] Token inválido, ausente ou de outro projeto: 401 sem pista de qual caso foi.
- [x] Corpo inválido: 400 em português, nada gravado.
- [x] Ambiente ou serviço desconhecido (ou ambíguo): aceito e marcado "sem correspondência".
- [x] Mesma chamada repetida: uma observação só.
- [x] Dados de uma equipe nunca aparecem para outra; tabelas novas com RLS.
- [x] O banco nunca guarda o token, só o hash; nenhuma resposta, log ou erro o repete.
- [x] A varredura de neutralidade continua verde.
- [x] A tela cobre carregando, vazio, erro, sem permissão (membro) e "token novo, copie agora"; funciona só com teclado e a 375px.
- [x] Os cinco portões verdes.

## Fora de escopo

- Aplicar o aviso ao ambiente (branches, data, status), evento no histórico e Restaurar (histórias de regras e sync).
- Leitura nativa das plataformas (adaptadores) e webhooks.
- Assinatura HMAC; retenção configurável.

## Plano

1. **`packages/shared/src/pipeline-notice.ts`** (TDD): `deployNoticeSchema` (corpo do aviso), `deployNoticeResultSchema`, `pipelineNoticeViewSchema` (token sem valor + últimas observações + trechos), `ingestTokenCreatedSchema`.
2. **Banco**: `IngestToken` e `DeployObservation` no `schema.prisma`, migração com RLS ligado (sem políticas), índice único do hash e da chave de duplicata.
3. **API** (`apps/api/src/pipeline-notice/`): `ingest-token.ts` (gerar e conferir, puro, com teste unitário), `PipelineNoticeService` (admin: ver e gerar), `IngestService` (aviso: autenticar pelo token, casar, gravar, limitar), dois controllers, módulo. Trechos em `adapters/pipeline-snippets.ts`.
4. **Design**: `docs/design/screens/App-Config-Aviso-*.html` (sem nome de marca) e uma seção em `SCREENS.md`.
5. **Web** (`features/pipeline-notice/`): painel com estados, botão Gerar/Gerar de novo com confirmação, cartão "copie agora", lista de avisos, trechos com botão Copiar.
6. **Testes**: unitários, integração (`apps/api/test/pipeline-notice.int-spec.ts`: token, isolamento, duplicata, limite de 500, sem vazamento), e2e (`e2e/pipeline-notice.spec.ts`).
7. **Docs**: `.env.example` (`PUBLIC_API_URL`), README da fase, esta história.

## Pareceres da revisão (2026-12-06)

Parecer do revisor: **APROVADO**, sem bloqueantes.

- **Corrigido no PR:** token trocado entre a conferência e a gravação do aviso (agora o hash é reconferido na própria gravação, com teste); painel não afirma "só administradores" antes de a sessão carregar; trecho do pipeline da Azure usa a branch completa.
- **Registrado em `pendencias.md`:** dois admins com a tela antiga (gerar sem o aviso do modal); `PUBLIC_API_URL` obrigatória em produção (história 12); token vazado apagando o histórico de avisos (história que aplicar os avisos).
- **Descartado:** casamento e gravação não atômicos entre si (a observação reflete o instante do aviso). A coluna `source` fica sem leitura hoje de propósito: a história que aplicar os avisos a usa.

## Atualização (chore 03, 2026-12-07)

O trecho "GitHub Actions" passou a usar a action pública `oabnerwilliam/dotenv-actions/notify-deploy@v1`, em vez de `curl` + `jq`. Os trechos de GitLab, Bitbucket e Azure seguem com `curl`. Ver `docs/backlog/chore/03-action-aviso-pipeline.md`.

Depois (chore 04), o trecho passou a citar a **v2** da action: a entrada `url` leva só a **base** do .env (a action acrescenta `/ingest/deploys`), e `ENV_API_URL` no ambiente do workflow dispensa o `url:`. O GitHub não permite `vars` em action composite, então a variável do repositório só chega se o workflow a repassar. Ver `docs/backlog/chore/04-action-v2-base.md`.
