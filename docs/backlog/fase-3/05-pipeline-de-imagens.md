# 05 — Pipeline de imagens, deploy e rollback

**Estado:** concluída (2026-12-17, com três testes em [pendencias.md](../pendencias.md); tarefas 1 a 4 no [PR #117](https://github.com/oabnerwilliam/dotenv/pull/117)) · **Branch:** `chore/f3-05-pipeline-de-imagens` · **Depende de:** 04 · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" item 7 · **Tela:** nenhuma

Como dono do app, quero gerar as imagens e publicar ou voltar uma versão com um clique, quando eu decidir, para o deploy ser repetível e o rollback não depender da minha memória.

## Critérios de aceite

- [x] Actions → **Build** → **Run workflow** envia ao GHCR as imagens `api`, `migrate` e `web` do último commit da `main`, etiquetadas com o commit. Os pacotes são privados. Merge e PR não enviam nada.
- [x] O Build tem a caixa **"fazer deploy também"**: marcada, o Deploy roda na mesma execução, logo depois de as imagens subirem.
- [ ] O Build recusa commit cujo CI não esteja verde. **Sem teste na produção** ([pendencias.md](../pendencias.md)).
- [ ] Actions → **Deploy** → **Run workflow**, sozinho: com o campo "versão" vazio publica o último commit da `main`; com um commit anterior, volta para ele, sem reconstruir. **Sem teste na produção** ([pendencias.md](../pendencias.md)).
- [x] A VPS não constrói nada: baixa as imagens da versão pedida, migra e sobe.
- [ ] Versão sem imagens, ou fora da `main`: o Deploy falha **antes** de mudar qualquer coisa no ar. **Sem teste na produção** ([pendencias.md](../pendencias.md)).
- [x] Migração que falha deixa a API anterior no ar.
- [x] Depois de subir, o Deploy roda o `conferir-publico.mjs` de fora e só fica verde se tudo sair `OK`.
- [x] O log da execução diz a versão anterior e a nova.
- [x] A chave guardada no GitHub só consegue pedir uma publicação: não abre terminal, não encaminha portas, não roda outro comando.
- [x] Um comando manual na VPS (`dc up`, reinício do servidor) continua na versão publicada.
- [x] Nenhum domínio, IP, chave ou `.env` no git nem nos logs.
- [x] `docs/operacao/vps.md` descreve a preparação, a publicação e a volta de versão.

## Abordagens

Como o clique chega à VPS:

| Opção | Troca |
|---|---|
| **A. Chave SSH restrita (escolhida)** | O resultado aparece no GitHub. Exige preparar usuário, script e permissão na VPS uma vez. |
| B. A VPS busca sozinha | Nenhuma chave no GitHub, mas há espera, e uma falha só aparece olhando a VPS. |

Descartadas: chave SSH comum com `sudo` liberado (se vazar, entrega o servidor) e executor do GitHub instalado na VPS (arriscado em repositório público).

Disparo (usuário): **botão**, para as imagens e para o deploy. Descartados: enviar imagens a cada merge (era a direção do esqueleto) e deploy automático.

## Desenho

### Workflow "Build" (manual)

- `workflow_dispatch` com uma caixa (`boolean`) "fazer deploy também", desmarcada por padrão. O `ci.yml` não muda.
- Só sobre a `main`. Antes de construir, confere que o CI daquele commit passou.
- **Constrói sempre as três imagens**, e uma versão é um `TAG` só. API e migração usam o cache de camadas do Actions, então saem quase de graça quando não mudam. O front não usa cache: ele levaria o domínio para o cache do Actions, que PRs de fora conseguem ler.
- O domínio entra no front durante o build ([ADR 0010](../../adr/0010-imagens-de-producao.md)): vem do segredo `DOMINIO` do repositório. Publicar sem anexar os argumentos de build aos metadados da imagem (`provenance`).
- Com a caixa marcada, chama o Deploy (`workflow_call`) depois de enviar as imagens, com o mesmo commit.

### Workflow "Deploy"

- Roda pelo botão (`workflow_dispatch`, com o campo "versão") ou chamado pelo Build. Um de cada vez (`concurrency`).
- Chave SSH, endereço e impressão digital da VPS são segredos de um **environment** `producao`, restrito à `main`: nenhum workflow de PR os lê.
- A versão (commit inteiro) vai pela entrada padrão do SSH, junto com o `GITHUB_TOKEN` da própria execução, que expira com ela. **A VPS não guarda credencial do GHCR.**

### Na VPS

- Usuário próprio para a Action, sem `sudo` além de um único script. A chave dele é restrita (`restrict,command=…`).
- O script fica em `/usr/local/bin`, pertence ao `root` e é instalado à mão: um merge não o altera.
- Ordem: validar o formato → conferir que o commit está na `main` → baixar as imagens → só então trocar o código (compose e `Caddyfile`) → migrar → subir → recriar o `caddy`.
- Guarda a versão no ar e apaga imagens antigas, mantendo a atual e a anterior.
- Não volta sozinho se a versão nova não ficar saudável: o Deploy fica vermelho e o usuário publica a anterior.

### Compose

Os mesmos serviços, com o nome das imagens configurável. No computador e no CI continua construindo local; na VPS usa o GHCR.

## Limites

- Voltar a imagem **não desfaz migração**. O guia avisa.
- Só dá para voltar a versões que tiveram o Build rodado.
- A troca derruba o app por alguns segundos; medir e anotar no guia.
- Quem controla a `main` controla o servidor, porque o compose e as imagens vêm dela.

## Fora de escopo

Build ou deploy automático no merge. Zero indisponibilidade. Action `notify-deploy` avisando o app em produção (registrar em `pendencias.md`). Cache nos outros trabalhos do CI. Backup (06).

## Ajustes na execução (2026-12-14)

- **Os três pacotes do GHCR são criados à mão, privados, antes do primeiro Build**, e o Build se recusa a enviar se um não existir ou abrir sem login (`conferir-pacotes.mjs`). A documentação do GitHub se contradiz sobre a visibilidade de pacote criado por workflow em repositório público, e pacote público não volta a ser privado.
- **Resumo e registro do build desligados:** mostrariam os argumentos do build, com o domínio.
- **A saída do `compose` fica na VPS** (`/var/log/dotenv-deploy.log`), e não no log do Actions: a da migração pode citar dados do banco, e uma conexão cortada no meio não derruba a troca.
- Publicar de novo a mesma versão não apaga imagens, para não perder a anterior.
- O Deploy confere os quatro segredos e o formato do `DOMINIO` antes de começar, e esconde do log os endereços do domínio.
- Da revisão: trava na VPS (`flock`, um deploy de cada vez), o código volta em qualquer falha anterior à troca do `.env`, e as imagens do Docker Hub são baixadas antes de migrar.
- **Sem teste:** o caminho do script como `root` (que troca de usuário pelo `runuser`). A conferência em contêiner foi barrada pelo git-guard; a tarefa 5 o exercita na VPS. Uma falha ali para antes de mudar qualquer coisa.

## Resultado (2026-12-17)

- **Provado pelos logs:** quatro Builds com deploy, todos verdes, com a conferência de fora `OK`, a versão anterior e a nova no log, e sem domínio nem IP. O domínio e o IP também não estão no git.
- **Provado por teste automatizado:** a migração que falha deixa a versão anterior no ar.
- **Confirmado pelo usuário:** pacotes privados; chave restrita (pela configuração na VPS); imagens do GHCR, mantidas depois do reboot; `.git/HEAD` continua do usuário dono da pasta.
- **Nunca rodou na produção:** o Build recusar commit sem CI verde, o botão **Deploy** sozinho (voltar versão) e o Deploy de versão sem imagens.

## Passos do usuário

- Criar os três pacotes privados no GHCR (passo 1 do guia).
- Criar os segredos no GitHub (`DOMINIO` e os do environment `producao`).
- Criar na VPS o usuário, a chave e o script, seguindo o guia.
- Conferir que os três pacotes do GHCR continuam privados.

## Plano de implementação

Execução na sessão principal (`superpowers:executing-plans`), com TDD, commits pequenos e revisor no fim.

**Objetivo:** dois botões no GitHub (Build e Deploy) que levam uma versão testada até a VPS, ou de volta.

**Arquitetura:** o compose passa a aceitar o nome das imagens de fora. Um script na VPS, chamado por uma chave SSH restrita, faz a troca. O Build envia as imagens e, se pedido, chama o Deploy.

**Tecnologias:** GitHub Actions, GHCR, Docker Compose, bash, `node:test`.

### Restrições

- Repositório e logs **públicos**: nenhum domínio, IP, chave ou `.env` no git. O script nunca imprime o token, o `.env` nem log de contêiner.
- Actions fixadas por SHA, como no `ci.yml`: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1), `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1` (v7.1.0), `docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069` (v4.4.1), `docker/login-action@8aa5831fb8d48d8f76594c7ddde61ae58019f550` (v4.8.0), `docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc` (v7.4.0).
- `permissions: {}` no topo dos workflows novos; cada trabalho pede só o que usa.
- Entrada de quem clica chega ao shell por variável de ambiente, nunca interpolada com `${{ }}` dentro do `run`.
- Imagens: `ghcr.io/oabnerwilliam/dotenv-{api,migrate,web}:<commit de 40 caracteres>`.
- Nenhuma mudança em `apps/` nem em `packages/`. Se algo exigir, **parar e perguntar**.
- O script usa só o que o Ubuntu e o Git Bash têm (`bash`, `git`, `docker`, coreutils).

### Foco da revisão

1. Segredo `DOMINIO` vazio ou com `https://`: o Build para com a mensagem, sem enviar um front quebrado (tarefa 3).
2. `root` com `umask 077`: o `Caddyfile` que o script baixa continua legível pelo proxy (tarefa 2).
3. Alguém editou um arquivo do repositório na VPS: o Deploy para antes de migrar (tarefa 2).
4. Volta para uma versão com migrações mais novas já aplicadas: o `migrate` antigo passa sem fazer nada (tarefa 4).
5. Volta para uma versão anterior: a conferência de fora usa os itens **daquela** versão, e não os da `main` (tarefa 3).

### Tarefa 0: fechar a 04 (com o usuário)

**Arquivos:** `docs/backlog/fase-3/04-vps-e-primeiro-deploy.md`, `README.md` da fase 3.

- [x] Perguntar o que foi conferido das tarefas 4 e 5 da 04 (conferência de fora, roteiro com duas contas, continuar logado, IP no log, limite de requisições) e marcar só o confirmado. O que faltar fica na 04 ou em `pendencias.md`, como o usuário decidir.

### Tarefa 1: compose com o nome das imagens configurável

**Arquivos:** `infra/producao/compose.yml`, `infra/producao/.env.example`, `scripts/smoke-stack.mjs`.

**Produz:** `image: ${REGISTRO:-env-producao}-{api,migrate,web}:${TAG:-local}`; `.env.example` com `REGISTRO` e `TAG` comentados e a nota de que o Deploy os escreve.

- [x] No `smoke-stack`, conferir por `compose config --format json` que, sem `REGISTRO`, as imagens são `env-producao-*:conferencia`, e que com `REGISTRO=ghcr.io/acme/app` viram `ghcr.io/acme/app-*`. Ver falhar (`pnpm smoke:stack`).
- [x] Mudar o compose; ver passar.
- [x] Commit: `chore(fase 3): deixa o nome das imagens de produção configurável`.

### Tarefa 2: script de deploy

**Arquivos:** criar `infra/producao/dotenv-deploy.sh` e `infra/producao/__tests__/dotenv-deploy.test.mjs`.

**Consome:** `REGISTRO` e `TAG` da tarefa 1.

**Produz:** o comando `dotenv-deploy`, sem argumentos. Entrada padrão: linha 1 o commit, linha 2 o token. Sai com 0 só se o app ficar saudável. Configuração opcional em `/etc/dotenv-deploy.conf` (`REPO=`, padrão `/home/deploy/dotenv`; o caminho do arquivo troca por `DOTENV_DEPLOY_CONF`, para o teste).

Regras:
- `umask 022`; `git` roda como o dono da pasta (`runuser`) quando o script é `root`.
- Login no GHCR com `DOCKER_CONFIG` numa pasta temporária, apagada na saída, dê certo ou não.
- `docker pull` das três imagens pelo nome completo, **sem depender do compose que está na VPS** (no primeiro deploy ele ainda é o antigo).
- Ordem: validar → `git fetch origin main` e `merge-base --is-ancestor` → pull → `git checkout --detach <commit>` → `compose run --rm migrate` → grava `REGISTRO` e `TAG` no `.env` → `compose up -d --wait --no-build` → recria o `caddy` → apaga imagens `dotenv-*` que não sejam a atual nem a anterior.
- Migração falhou: volta o checkout ao commit anterior, sem tocar no `.env` nem subir nada.
- O `.env` é trocado de forma atômica, mantendo dono, modo e todas as outras linhas.
- Imprime a versão anterior (`local` se não houver `TAG`) e a nova.

O teste usa um repositório git temporário (origem e clone) e um `docker` falso no `PATH`, que anota as chamadas e falha quando mandado. No Windows, usar o bash do Git (achado por `git --exec-path`), nunca o do WSL.

- [x] Testes:
  - `recusa o que não é um commit inteiro`: vazio, `main`, `abc1234`, 40 letras `g`, `<sha>; id` → sai ≠ 0 e o `docker` não é chamado.
  - `recusa sem token` e `recusa commit fora da main` (o checkout não muda).
  - `sem imagem, não muda nada`: o pull falha → `HEAD` e `.env` iguais, sem `run` nem `up`.
  - `publica na ordem`: `login`, três `pull`, `run migrate`, `up`, `up caddy`; `HEAD` no commit; `.env` com um `REGISTRO` e um `TAG`, o resto idêntico.
  - `migração que falha deixa a versão anterior`: `HEAD` e `.env` como antes, sem `up`.
  - `app que não fica saudável sai com erro`: o `.env` já tem a versão nova.
  - `alteração local no repositório para antes de migrar`.
  - `arquivo baixado continua legível com umask 077` (pular no Windows).
  - `não imprime o token nem o .env` e `não deixa a credencial no disco`.
  - `guarda só a imagem atual e a anterior`.
- [x] Ver falhar (`node --test "infra/producao/__tests__/*.test.mjs"`), implementar, ver passar; `shellcheck infra/producao/dotenv-deploy.sh` sem avisos.
- [x] Commit: `chore(fase 3): cria o script de deploy da VPS`.

### Tarefa 3: workflows Build e Deploy

**Arquivos:** criar `.github/workflows/build.yml`, `.github/workflows/deploy.yml` e `infra/producao/__tests__/workflows.test.mjs`; mudar `scripts/lib/plan-gates.mjs` e `scripts/__tests__/plan-gates.test.mjs`.

**Consome:** o protocolo da tarefa 2; `normalizarDominio` do `conferir-publico.mjs`.

**`build.yml`** (`name: Build`): `workflow_dispatch` com `deploy` (`boolean`, padrão `false`, "Fazer deploy também").
- `conferir`: falha fora da `main`; falha se o `ci.yml` do `push` daquele commit não for `success` (`gh run list --commit`, com `actions: read`).
- `imagens` (`packages: write`): falha se `normalizarDominio(DOMINIO) !== DOMINIO`; envia `api`, `migrate` e `web` no mesmo trabalho, com `provenance: false`. Cache `type=gha` só em `api` e `migrate`. O `web` recebe os mesmos três `VITE_*` do compose, com `secrets.DOMINIO`.
- `deploy`: `if: inputs.deploy`, `uses: ./.github/workflows/deploy.yml`, `with: versao: ${{ github.sha }}`, `secrets: inherit`, com `contents: read` e `packages: read` no trabalho que chama (sem isso, o chamado não recebe permissão nenhuma).

**`deploy.yml`** (`name: Deploy`): `workflow_dispatch` e `workflow_call`, ambos com `versao` (texto, opcional).
- Um trabalho, `environment: producao`, `concurrency: { group: deploy, cancel-in-progress: false }`, `contents: read` e `packages: read`.
- Falha fora da `main`; `versao` vazia vira `origin/main`; resolve o commit inteiro com `git rev-parse`.
- SSH como `publicador`, com `StrictHostKeyChecking=yes` e o `known_hosts` vindo de segredo; manda commit e `github.token` pela entrada padrão.
- Depois: `git checkout` do commit publicado e `node infra/producao/conferir-publico.mjs "$DOMINIO"`.

Segredos: `DOMINIO` no repositório; `VPS_HOST`, `VPS_SSH_KEY` e `VPS_KNOWN_HOSTS` no environment `producao`.

- [x] Teste `workflows.test.mjs` (lê os arquivos como texto): os `args` `VITE_*` do `build.yml` têm os mesmos nomes e valores do compose; os três nomes de imagem batem com os do script; há `provenance: false`; o `build.yml` chama `normalizarDominio`; no `deploy.yml`, o `checkout` do commit vem antes do `conferir-publico.mjs`; toda `uses:` externa tem SHA de 40 caracteres.
- [x] Teste do `planGates`: mudou `.github/workflows/`, roda os testes de `infra`.
- [x] Ver falhar, escrever, ver passar.
- [x] `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest` sem erros.
- [x] Commit: `chore(fase 3): cria os workflows de Build e Deploy`.

### Tarefa 4: guia, decisão e entrega

**Arquivos:** `docs/operacao/vps.md`, `docs/operacao/producao-local.md`, `docs/operacao/imagens.md`, `docs/adr/0011-deploy-por-botao.md`, `docs/backlog/pendencias.md`, `README.md` da fase 3.

- [x] Guia, seção "Deploy pelo GitHub", nesta ordem: criar o usuário `publicador` sem senha e sem grupo; gerar um par de chaves só para isso; `authorized_keys` com `restrict,command="sudo /usr/local/bin/dotenv-deploy"`; `sudoers` `publicador ALL=(root) NOPASSWD: /usr/local/bin/dotenv-deploy ""` (conferido com `visudo -c`); instalar o script (`install -o root -m 755`) e o `.conf`; obter a linha do `known_hosts` e comparar a impressão digital na VPS; criar o environment `producao` restrito à `main` e os quatro segredos; apagar a chave privada local.
- [x] No mesmo guia: publicar, voltar versão e o que o log diz; **não rodar `git pull` nem `dc build` na VPS**; reinstalar o script quando ele mudar; migração falhada com a imagem da versão nova (`sudo TAG=<commit> docker compose …`); os pacotes têm de estar privados; "Atualizar o app" antigo sai.
- [x] Conferir o foco 4 no banco de testes: inserir em `_prisma_migrations` uma migração concluída que não existe na pasta e rodar `prisma migrate deploy`; tem de sair 0 sem aplicar nada. Desfazer a linha.
- [x] ADR 0011: deploy por botão, chave restrita e script do `root`; alternativas descartadas.
- [x] `pendencias.md`: avisar o próprio .env a cada deploy (`notify-deploy`).
- [x] Commit: `docs(fase 3): documenta o Build e o Deploy`.
- [x] `pnpm gates --all`; revisor; PR `chore(fase 3): cria o Build e o Deploy pelo GitHub`; merge.

### Tarefa 5: provar na VPS (usuário, com o guia)

Os botões só aparecem depois do merge, então esta tarefa vem depois dele.

- [x] Preparar a VPS e os segredos pelo guia, sem colar chave nem `.env` no chat.
- [x] Antes de apagar a chave local, conferir que ela não faz outra coisa: `ssh -i <chave> publicador@<vps> id` não roda o `id`, e `-L` é recusado. A chave já tinha sido apagada: conferido pela configuração na VPS (`authorized_keys`, grupos do `publicador` e `sudoers`).
- [ ] Clicar em Build com o CI ainda rodando ou em commit sem CI verde, se houver a ocasião: recusa.
- [ ] Deploy de um commit sem imagens: falha, e o app segue no ar.
- [ ] Build com a caixa marcada: verde; `dc ps` mostra as imagens do GHCR; login continua; anotar quanto o app ficou fora. Verde e com as imagens do GHCR; **o tempo fora não foi medido**.
- [x] Na VPS, depois desse primeiro deploy: `ls -l .git/HEAD` mostra o dono `deploy` e `-rw-r--r--` (prova o caminho como `root`, que não tem teste: todo checkout reescreve esse arquivo).
- [ ] Depois do merge do registro (há um commit novo): Build com deploy e, em seguida, Deploy com o commit anterior: volta sem reconstruir.
- [x] `sudo reboot`: volta na mesma versão.
- [x] Conferir no GitHub que os três pacotes são privados e que os logs não mostram o domínio nem o IP.
- [x] Marcar a história e os índices. PR `docs(fase 3): registra o deploy pelo GitHub`.
