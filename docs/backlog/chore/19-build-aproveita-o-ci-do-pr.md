# Chore 19 — O Build aproveita o CI do PR

**Estado:** concluída · **Branch:** `chore/19-build-aproveita-o-ci-do-pr` · **Tela:** nenhuma · **Origem:** pedido do usuário em 2026-12-24

## Por quê

Para publicar, é preciso esperar o CI rodar de novo na `main` depois do merge (uns 20 min), mesmo quando o código é o mesmo que acabou de passar no PR. Aconteceu nos PRs #145, #147, #148 e #149.

## Regra

O passo "conferir" do Build decide nesta ordem, para o commit da `main`:

1. O CI da `main` já terminou: verde passa; qualquer outro resultado recusa. Vermelho nunca é ignorado.
2. Ainda não terminou: passa se **as três** forem verdadeiras:
   - o commit é o merge de um PR para a `main`;
   - o conteúdo dos dois é idêntico (mesma árvore do git no commit da `main` e no último commit do PR);
   - a execução mais recente do CI (`pull_request`) nesse último commit está verde.
3. Senão, recusa e pede para esperar o CI da `main`, como hoje.

Ajustes da revisão (2026-12-24), que deixam a regra mais restrita: CI da `main` rodando de novo recusa; e o último commit do PR precisa conter o anterior da `main`, porque o CI do PR testa a junção com a base.

## Caminhos considerados

| Caminho | Troca |
|---|---|
| **Aproveitar o CI do PR (escolhido em 2026-12-24)** | Acaba a espera depois do merge sem pular teste. Não ajuda quando o PR ficou desatualizado em relação à `main`. |
| Checkbox para publicar sem conferir o CI | Mais simples e vale até com o CI vermelho, mas leva código não testado à produção, e voltar a versão não desfaz migração. |
| Acelerar o CI (testes de ponta a ponta em paralelo) | Reduz também a espera antes do merge; dá mais trabalho e o ganho não foi medido. Fica fora desta história. |

## Partes

- `infra/producao/conferir-ci.mjs`, com a regra, no padrão dos outros `conferir-*.mjs`; testes em `infra/producao/__tests__/`.
- `.github/workflows/build.yml`: o trabalho `conferir` baixa o código, chama o script e ganha só permissões de leitura (`contents`, `actions`, `pull-requests`).
- ADR 0018 registrando a regra; ajustes em `docs/adr/0011-deploy-por-botao.md` e `docs/operacao/vps.md`.

## Limite conhecido

O CI da `main` continua rodando. Se ele falhar **depois** de o Build ter passado (teste instável, ou vulnerabilidade publicada nesse intervalo), a versão pode já estar em produção; o GitHub avisa a falha por e-mail.

## Fora de escopo

Checkbox para pular o CI, mudanças no Deploy e aceleração do CI.

---

# Plano de implementação

**Objetivo:** o Build construir logo após o merge quando o CI do PR já testou o mesmo conteúdo.

**Arquitetura:** a regra sai do shell do `build.yml` e vai para um script Node, que consulta a API do GitHub por uma função injetada (testável sem rede).

**Tecnologia:** Node 22, `node:test`, GitHub Actions, API REST do GitHub.

**Execução:** na sessão principal, com TDD, e o `revisor` no fim (regra do `CLAUDE.md`).

## Regras globais

- Na dúvida, recusa: resposta da API diferente de 200, ou campo ausente, para o Build.
- Workflow sem `${{ }}` dentro de comando, ações fixadas por SHA, permissões só de leitura no `conferir` (testes que já existem em `workflows.test.mjs`).
- O log é público. Commits em português, sem `Co-Authored-By`.

## Casos que mais podem morder

1. CI da `main` já vermelho (ou cancelado) com o PR verde: recusa.
2. PR desatualizado em relação à `main` (árvores diferentes): recusa enquanto o CI da `main` não terminar.
3. Commit direto na `main`, sem PR: idem.
4. CI do PR rodado de novo e agora vermelho ou em andamento: vale o estado atual, recusa.
5. API do GitHub com erro ou limite de uso (403, 500): recusa.

## Tarefa 1: a regra, em `infra/producao/conferir-ci.mjs`

**Arquivos:** criar `infra/producao/conferir-ci.mjs` e `infra/producao/__tests__/conferir-ci.test.mjs`.

**Interfaces que produz:**

- `conferirCi(commit: string, consultar: (caminho: string) => Promise<object>): Promise<{ por: 'main' } | { por: 'pr', numero: number }>`; lança `Error` com o motivo da recusa.
- `consultarGitHub(repositorio: string, token: string, buscar = fetch)`: devolve o `consultar`, que faz `GET https://api.github.com/repos/{repositorio}/{caminho}`, com prazo de 10 s, e lança em status diferente de 200.

Consultas, na ordem (conferidas na API real com o commit do #149):

1. `actions/workflows/ci.yml/runs?head_sha={commit}&event=push&branch=main&per_page=1`: se `workflow_runs[0].status === 'completed'`, decide só por `conclusion`.
2. `commits/{commit}/pulls`: o item com `merged_at`, `base.ref === 'main'` e `merge_commit_sha === commit`.
3. `git/commits/{sha}` do commit e de `head.sha`: comparar `tree.sha`.
4. `actions/workflows/ci.yml/runs?head_sha={head}&event=pull_request&per_page=1`: exige `completed` e `success`.

- [x] **Passo 1: testes que falham.** Um GitHub de mentira (`consultar` que responde por caminho). Casos:
  - `main` verde: `{ por: 'main' }`, sem consultar o PR.
  - `main` `failure` e `cancelled`, com o PR verde: rejeita com `/CI da main/`.
  - `main` em andamento, e também sem execução, com PR idêntico e verde: `{ por: 'pr', numero: 149 }`.
  - sem PR, PR não mergeado, base diferente de `main`, `merge_commit_sha` de outro commit: rejeita com `/não veio de um PR/`.
  - árvores diferentes: rejeita com `/difere do PR #149/`.
  - CI do PR `failure`, `in_progress` ou sem execução: rejeita com `/CI do PR #149/`.
  - `consultarGitHub` com 403 e 500: rejeita com `/GitHub respondeu/`.
- [x] **Passo 2:** `node --test infra/producao/__tests__/conferir-ci.test.mjs`. Esperado: falha, o módulo não existe.
- [x] **Passo 3:** implementar. Como programa, lê `COMMIT`, `REPOSITORIO` e `GH_TOKEN`; imprime por onde conferiu, ou `::error::<motivo>` e sai com 1. Usa `exigir` de `conferir-publico.mjs`.
- [x] **Passo 4:** rodar de novo. Esperado: tudo passa.
- [x] **Passo 5:** commit `chore: regra do Build que aproveita o CI do PR`.

## Tarefa 2: ligar no Build e documentar

**Arquivos:** modificar `.github/workflows/build.yml`, `infra/producao/__tests__/workflows.test.mjs`, `docs/adr/0011-deploy-por-botao.md`, `docs/operacao/vps.md` (linhas 426 e 497), esta história, `docs/backlog/chore/README.md` e `docs/backlog/README.md`; criar `docs/adr/0018-build-aproveita-o-ci-do-pr.md`.

- [x] **Passo 1: teste que falha.** Trocar `o Build recusa commit sem CI verde` (que roda o shell antigo) por um que exige, no `build.yml`: `node infra/producao/conferir-ci.mjs` antes do primeiro `docker/build-push-action`, e `actions: read`, `contents: read` e `pull-requests: read` no trabalho `conferir`.
- [x] **Passo 2:** `node --test "infra/**/__tests__/*.test.mjs"`. Esperado: só o teste novo falha.
- [x] **Passo 3:** no `conferir`, manter "Só sobre a main" e acrescentar `checkout` e `setup-node` (mesmos SHAs do trabalho `imagens`) antes do passo "O CI deste commit passou", que passa a chamar o script com as mesmas três variáveis. Atualizar o comentário do topo.
- [x] **Passo 4:** documentos: a regra no ADR 0018, o item 1 do ADR 0011 apontando para ele, o guia e os índices do backlog.
- [x] **Passo 5:** `pnpm gates`. Esperado: verde.
- [x] **Passo 6:** commit `chore: Build constrói logo após o merge quando o CI do PR testou o mesmo conteúdo`.

**Depois do merge:** o primeiro **Build** confirma no log "conferido pelo PR". Quem roda é o usuário.
