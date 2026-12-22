# 03 — Action com o endereço do .env embutido e `project` opcional

**Estado:** concluída em 2026-12-22 (parte B: [dotenv-actions#3](https://github.com/oabnerwilliam/dotenv-actions/pull/3); parte A: [dotenv#139](https://github.com/oabnerwilliam/dotenv/pull/139); tag `v2.2.0` publicada e `v2` movida para ela em 2026-12-22, com o aval do usuário) · **Branch:** `feat/f4-03-action-sem-url` (neste repositório) e `feat/url-embutida` (em `dotenv-actions`) · **Depende de:** fase 4: 02 · **Spec:** fase 2, §5.3 · **Tela:** alterada (painel "Aviso do pipeline": um trecho novo e uma frase) · **ADR:** [0015](../../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md) · **Origem:** pedido do usuário, 2026-12-22

Como pessoa que mantém o pipeline de uma empresa, quero avisar o .env passando só `environment` e `service`, para o workflow não repetir o endereço do .env nem o identificador do projeto.

## O que a história faz

1. A action `notify-deploy` passa a conhecer o endereço oficial do .env: vale `url`; senão `ENV_API_URL`; senão o embutido.
2. No modo sem segredo, `project` fica opcional. A API aceita o aviso sem `X-Project-Id` quando exatamente um projeto tem o repositório **confirmado** (ADR 0015). O primeiro aviso de cada repositório continua levando o `project`.
3. O painel ganha o trecho "GitHub Actions (mínimo)", só com `environment` e `service`, e explica quando ele vale.

Fica igual: o token `envp_…`, o caminho com `X-Project-Id` e todas as outras plataformas.

## Decisões do usuário (2026-12-22)

1. **Embutir o endereço como padrão** (último recurso). O domínio passa a aparecer no repositório público da action.
2. **`project` opcional**, e a regra da API é: **só repositório já confirmado**; o primeiro aviso precisa do `project`. A alternativa "também por nome, se for único" foi descartada (abre captura por cadastro de nome alheio).
3. **O painel mostra uma variação com o exemplo mínimo**, além do trecho completo (que mantém `url:` e `project:`). O painel é a vitrine do produto: a variação tem de aparecer sempre que o modo sem segredo estiver disponível.

## Decisões técnicas (minhas, aprovadas com o plano)

- O endereço embutido mora no `notify.sh`, não no `action.yml` (senão a `ENV_API_URL` nunca seria lida).
- Cabeçalho `X-Project-Id` presente e malformado continua sendo 401: nunca cai no caminho sem projeto.
- Sem `project`, projetos arquivados não contam; cadastro por nome (ainda não confirmado) nunca conta.
- A mensagem de erro da action, num 401 sem `project`, sugere informar o `project`.
- O trecho completo do painel continua com `url:` (serve a qualquer instalação). O mínimo traz um comentário com as duas condições: repositório "Confirmado" e .env oficial (senão, `url`).

## Restrições do projeto

As da [história 02](02-aviso-do-pipeline-por-oidc.md#restrições-do-projeto-valem-para-todas-as-tarefas) (marca só em `adapters/`, isolamento entre equipes testado, logs só com ids, pt-BR, dados fictícios, commits em português sem `Co-Authored-By`).

## Critérios de aceite

- [x] Workflow com só `environment` e `service` (mais `permissions`) avisa o .env oficial quando o repositório já está confirmado em um único projeto: 202, observação no projeto certo.
- [x] Sem `project` e com o repositório só cadastrado (não confirmado): 401, nada gravado. Confirmado em dois projetos: 401. Repositório recriado (outro id): 401. Renomeado: 202.
- [x] Um cadastro de nome alheio, não confirmado, nunca captura nem bloqueia os avisos de um repositório confirmado em outro projeto.
- [x] Com `project` o comportamento é o de hoje; o token `envp_…` segue igual (a suíte atual passa sem edição).
- [x] `url` e `ENV_API_URL` continuam valendo e vencem o endereço embutido, nessa ordem.
- [x] O painel mostra "GitHub Actions (mínimo)" ao lado dos outros trechos quando o modo está disponível, com o comentário das duas condições; a seção de repositórios diz que, depois de "Confirmado", o `project` pode sair. Indisponível: nada disso aparece.
- [x] Nenhum segredo, JWT ou token no log; a varredura de neutralidade segue verde.
- [x] Os cinco portões verdes nos dois repositórios.

## Fora de escopo

- Aceitar cadastro por nome sem `project` (descartado no ADR 0015).
- O painel omitir `url:` no trecho completo quando a instalação for a oficial.
- Outras plataformas de pipeline.

## Plano

**Ordem:** primeiro a **parte B** (`dotenv-actions`, v2.2.0); depois a **parte A** (este repositório). Uma action nova contra uma API antiga só recebe 401 e ninguém tira o `project` antes de o painel mostrar o trecho mínimo. Os dois repositórios estão na allowlist do git-guard (conferir o arquivo no início da sessão). A tag da action é a exceção: pede o aval do usuário (tarefa B3).

### Parte A — `dotenv` (API, web, docs)

#### Tarefa A0 — Documentos e design [docs]
- ADR 0015 (aceita). Spec fase 2 §5.3: um parágrafo sobre o aviso sem `project` e o endereço embutido.
- `docs/design/screens/App-Config-Aviso.html`: o trecho "GitHub Actions (mínimo)" na lista de trechos, e a frase na seção "Repositórios autorizados"; ajustar `SCREENS.md`. Desktop e 375px, só tokens existentes.
- Commit: `docs: plano e decisão da action com endereço embutido`.

#### Tarefa A1 — Autenticação sem projeto
**Arquivos:** `apps/api/src/pipeline-notice/ingest-auth.service.ts`; testes em `__tests__/ingest-auth.service.spec.ts` e `apps/api/test/pipeline-identity.int-spec.ts`.

`byIdentity` com `projectId` ausente (cabeçalho **ausente**, não malformado) procura `ingestRepository` com `provider`, `externalId`, `ownerId` iguais aos do JWT, de projeto não arquivado, selecionando `projectId` e `project.teamId`. Um projeto distinto: segue com o mesmo `touch` de hoje. Zero ou mais de um: `unauthorized()`.

- [x] Testes (falhando antes), cada linha um `it`: confirmado em um projeto, sem cabeçalho: 202 e observação no projeto certo; só cadastrado (sem números): 401; confirmado em dois projetos da mesma equipe e de equipes diferentes: 401; cadastro de nome alheio não confirmado em outra equipe, com o verdadeiro confirmado: 202 no verdadeiro, e o cadastro alheio segue sem números; projeto arquivado não conta; repositório recriado (outro id): 401; renomeado: 202; cabeçalho malformado: 401 sem consultar o banco; repositório removido entre a conferência e a gravação: 401 e nenhuma observação; com cabeçalho e com token: igual a hoje.
- [x] Implementar. Commit `feat(api): aviso por identidade sem o projeto, para repositório já confirmado`.

#### Tarefa A2 — Trecho "GitHub Actions (mínimo)"
**Arquivos:** `apps/api/src/adapters/pipeline-snippets.ts`; teste `apps/api/src/adapters/__tests__/pipeline-snippets.spec.ts`; `pipeline-notice.service.ts` (só se a chamada mudar).

Com `oidc`, depois do trecho "GitHub Actions (sem segredo)", entra `github_actions_oidc_minimo` ("GitHub Actions (mínimo)"): `permissions` (`id-token: write`, `contents: read`), a action `@v2` com **só** `environment` e `service`, e um comentário: vale quando o repositório está "Confirmado" na lista (o primeiro aviso leva `project`, como no trecho acima) e quando este é o .env que a action usa por padrão; senão, acrescente `url` e `project`.

- [x] Testes (falhando antes): sem `oidc`, a lista é a de hoje; com `oidc`, 6 trechos, o novo sem `url:`, `project:`, `token:`, `secrets.` nem `curl`, com `id-token: write`, `@v2`, `environment` e `service`.
- [x] Implementar. Commit `feat(api): trecho mínimo do GitHub Actions no painel`.

#### Tarefa A3 — Painel (web)
**Arquivos:** `apps/web/src/features/pipeline-notice/RepositoriesSection.tsx` e o teste dele.

- [x] Teste (falhando antes): a seção traz uma frase dizendo que, depois de "Confirmado", o `project` pode sair do workflow; some com o modo indisponível. Nenhum texto de marca.
- [x] Implementar com os primitivos existentes. Commit `feat(web): explica o projeto opcional na seção de repositórios`.

#### Tarefa A4 — Ponta a ponta e fechamento
- [x] `e2e/pipeline-notice.spec.ts`: o trecho "GitHub Actions (mínimo)" aparece com o modo disponível, sem `project:` nem `url:`; o trecho completo segue com o `project`. Desktop e 375px, as três verificações de acessibilidade do projeto.
- [x] Docs: `docs/operacao/operacao.md` (o endereço oficial está na action; trocar de domínio pede nova versão dela); nota em `docs/operacao/vps.md` de que o domínio da API agora também aparece no repositório público da action; `.env.example` se algo mudar.
- [x] `pnpm gates --all` (`shared` não muda, mas a API é a base do e2e). Painel no navegador com Playwright, desktop e 375px, só teclado, tentando quebrar; capturas em `test-results/homologacao/`.
- [x] Revisor com a história e o diff; sugestões com destino; PR `feat(fase 4): action sem url e projeto opcional no aviso por OIDC`, comentário de pareceres, CI verde, squash; marcar concluída e atualizar os índices (README do backlog e `fase-4/README.md`).

### Parte B — `dotenv-actions` (v2.2.0)

#### Tarefa B1 — `notify.sh`
**Arquivos:** `notify-deploy/notify.sh`, `test/notify-deploy.test.sh`.

- Ordem da base: `ENV_URL`, depois `ENV_API_URL`, depois o embutido (constante no topo do script). O erro "informe a entrada url" deixa de existir.
- Modo sem segredo: `ENV_PROJECT` vazio é aceito e não envia `X-Project-Id`; preenchido, continua exigindo o formato de UUID. Num 401 com `ENV_PROJECT` vazio, a mensagem acrescenta a dica de informar o `project`.
- [x] Testes (falhando antes): `url` vence `ENV_API_URL`, que vence o embutido; o embutido é `https://` sem barra no fim e passa pela mesma validação de host; sem `project` no modo sem segredo: o servidor falso recebe o aviso **sem** `x-project-id`; com `project`: com o cabeçalho; `project` malformado: falha; 401 sem `project`: a mensagem traz a dica; modo token inalterado. O teste "sem url nem ENV_API_URL falha" muda: sem os dois, vale o embutido (nenhuma chamada sai da máquina: o teste só confere a precedência pela mensagem de erro de um embutido inválido ou por uma variável de teste, decidir na implementação).
- [x] `shellcheck` limpo. Commit `feat: endereço do .env embutido e project opcional`.

#### Tarefa B2 — `action.yml`, README e CI
- [x] `url` descreve o padrão; `project` passa a "opcional (veja o README)". README: o exemplo mínimo (`environment` e `service`), a ordem da base, a regra do primeiro aviso com `project`, o caso de dois projetos com o mesmo repositório e a tabela de entradas.
- [x] CI: o job `oidc` ganha um caso sem `project` e sem `url` (a base vem de `ENV_API_URL` do job, para falar com o servidor falso).
- [x] Commit `docs: exemplo mínimo e projeto opcional`.

#### Tarefa B3 — Entrega
- [x] `shellcheck`, testes e job `oidc` verdes; PR `feat: endereço do .env embutido e project opcional (v2.2.0)`; squash.
- [x] **Publicação (confirmar com o usuário antes):** tag `v2.2.0` e mover `v2`. A tag móvel muda, na hora, o que roda em todo workflow que usa `@v2`.

## Depois do merge (usuário)

- Fazer o deploy da API **antes** de tirar o `project` de qualquer workflow.
- Confirmar o repositório com um primeiro aviso com `project`; depois, trocar para o trecho mínimo.

## Riscos e limites conhecidos

- O primeiro aviso de cada repositório precisa do `project`.
- O mesmo repositório confirmado em dois projetos sempre exige `project`.
- O domínio fica no repositório público da action; mudá-lo exige nova versão dela.

## Resultado

Feito como planejado, com estes desvios e acréscimos:

- **Aviso no log ao cair no endereço embutido** (`::notice::`), e o risco entrou no ADR 0015: quem tem outro .env e esquece o `url` manda o token ao endereço oficial. O usuário aceitou o risco (2026-12-22) em vez de exigir `url` quando há token.
- **Texto de apoio do seletor** (`Snippets.tsx`): dizia para cadastrar o segredo mesmo com um trecho sem token marcado; passou a valer para qualquer trecho, nas telas do design também.
- **Consulta sem projeto:** o `take` deriva de `INGEST_REPOSITORIES_MAX + 1` e a deduplicação por projeto é no código (o `distinct` do Prisma é em memória e não combina com `take`).
- **Testes:** a integração do caminho sem projeto falha sem a mudança (6 casos vermelhos) e passa com ela; o CI da action prova, com o GitHub de verdade, o aviso sem `project` e sem `url`.
- **Local:** na rodada `--all`, API e `web` juntos estouraram timeouts por sobrecarga da máquina; rodando cada suíte sozinha, tudo passou (API 62 arquivos, `web` 1428 testes, e2e do painel).
- **Pareceres:** o revisor aprovou as duas partes sem bloqueantes. Sugestões: 1 importante corrigida (texto do seletor); `take`, teste do dono diferente, nota no ADR 0014, comentário do controller e a nota do desarquivamento corrigidos; índice da consulta registrado em `pendencias.md`; a frase nova sem e2e descartada (coberta no teste do `web`).

