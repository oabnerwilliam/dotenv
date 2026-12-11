# Fix 13 — Leitura de redeploy depois de um aviso do mesmo commit não é descartada

**Estado:** concluída (especificado e entregue em 2026-12-11, [PR #103](https://github.com/oabnerwilliam/dotenv/pull/103)) · **Branch:** `fix/f2-leitura-apos-aviso-mesmo-commit` · **Depende de:** [chore 07](07-redeploy-e-mesmo-deploy.md), fase 2: 05, 07, 10 · **Spec:** fase 2, §5.3 (leitura nativa × aviso do pipeline) · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-11

## O problema

Num projeto com dois workflows, um com `environment:` no job (a plataforma lê o deployment do GitHub) e outro com a action do aviso, o usuário refez o deploy do **mesmo commit, na mesma branch**, no mesmo ambiente, usando o workflow **sem o aviso**. O GitHub registrou o deployment, mas a plataforma não o leu: nada na lista de "Deploys recentes", nenhum evento, o ambiente liberado à mão continuou livre. Com o aviso, o mesmo deploy funcionou (branch, "em uso", Dev e ticket), o que confirmou o fix da [chore 07](07-redeploy-e-mesmo-deploy.md).

O deploy anterior daquele ambiente tinha entrado **pelo aviso**.

## Causa

Dois filtros anteriores à regra do "mesmo deploy" comparavam só serviço, ambiente e commit, sem olhar a hora:

1. `isTold`, em `DeployReaderService.save`: descartava a leitura cujo ambiente e commit já tinham um aviso retido. Um redeploy do mesmo commit, lido depois, era tomado pelo deploy que o aviso já contara e **nunca era gravado** (a cada rodada, o mesmo descarte). A decisão "deploy novo" mora em `aplicarObservacao` (`packages/shared/src/deploy-apply.ts`, com a janela de `SAME_DEPLOY_WINDOW_MS`), mas o filtro roda antes dela e a leitura não chegava lá.
2. `removeCodeTwins`, em `IngestService`: o aviso que chegava depois apagava **todas** as leituras de mesmo serviço, ambiente e commit, inclusive as de redeploys antigos, que somem do histórico de deploys recentes.

A [chore 07](07-redeploy-e-mesmo-deploy.md) corrigiu só o `aplicarObservacao` e registrou o `isTold` como limite conhecido ("raro; se aparecer, passa a considerar a janela de 5 minutos"). Apareceu na primeira vez que o usuário misturou aviso e leitura no mesmo commit.

## Decisão (usuário, 2026-12-11)

O "mesmo deploy" entre as duas fontes passa a valer **nos dois sentidos, só dentro da janela**: a até `SAME_DEPLOY_WINDOW_MS` (5 min) uma da outra. É a mesma constante e a mesma ideia do `aplicarObservacao`; nenhuma regra paralela.

## O que muda

- `apps/api/src/deploy-reader/deploy-reader.service.ts`: `isTold` busca também o `deployedAt` do aviso e só descarta a leitura a até 5 minutos dele. A hora da leitura é a do status de sucesso do deployment; a do aviso, o minuto do recebimento (a action sai do mesmo job e chega em menos de 1 min, como medido na chore 07).
- `apps/api/src/pipeline-notice/ingest.service.ts`: `removeCodeTwins` apaga só as leituras a até 5 minutos da hora do aviso.
- Nada muda no modelo, no contrato nem na tela.

## Testes

Integração, em `apps/api/test/deploy-reader.int-spec.ts` (grupo "o mesmo deploy contado pelo aviso do pipeline e pela plataforma"):

- Aviso do commit X e, 10 minutos depois, um deployment novo do mesmo commit e ambiente: a leitura é gravada e vale como deploy novo (observação, evento, `version` e data do ambiente). É o relato do usuário.
- Aviso do commit X e uma leitura de um redeploy anterior a mais de 5 minutos do aviso: o aviso só substitui a leitura da janela, e a antiga fica.
- Fronteira da janela, nos dois sentidos (achado do revisor): a 5 minutos exatos ainda é o mesmo deploy (limite inclusivo, como no `aplicarObservacao`); com 1 segundo a mais, é deploy novo. Conferido por mutação (`<=` virando `<` e `gte` virando `gt` derrubam os dois testes).
- Ajustados: os dois testes de "o aviso já chegou" usavam um deploy lido 30 minutos antes do aviso, que só era "o mesmo deploy" porque o filtro ignorava a hora. Passaram a ter a leitura a segundos do aviso, como na vida real.

## Limite conhecido

Um aviso que chega a mais de 5 minutos da leitura do mesmo deploy (pipeline muito lento) deixa de ser gêmeo da leitura: contam duas observações e, no ambiente, um segundo evento. É o mesmo limite da chore 07 (fontes diferentes, mais de 5 minutos), agora também na gravação.

## Critérios de aceite

- [x] Redeploy do mesmo commit lido da plataforma, depois de um aviso desse commit e fora da janela, gera o fluxo completo (observação, evento, versão, data).
- [x] Leitura e aviso do mesmo deploy, a segundos um do outro, continuam contando um deploy só, nas duas ordens.
- [x] O aviso que chega depois não apaga a leitura de um redeploy antigo do mesmo commit.
- [x] Portões verdes e parecer do revisor.

## Plano de implementação

1. Testes de integração falhando (os dois novos) e ajuste dos dois que supunham o filtro sem hora.
2. `isTold` e `removeCodeTwins` com a janela; testes passando.
3. `pnpm gates`, revisor, PR `fix(fase 2): leitura de redeploy depois do aviso do mesmo commit`.

Passos 1 e 2 feitos em 2026-12-11.
