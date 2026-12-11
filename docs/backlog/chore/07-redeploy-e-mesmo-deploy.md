# Fix 07 — Redeploy é deploy novo; "mesmo deploy" só dentro da janela

**Estado:** concluída (especificado e entregue em 2026-12-11, [PR #101](https://github.com/oabnerwilliam/dotenv/pull/101)) · **Branch:** `fix/f2-redeploy-e-mesmo-deploy` · **Depende de:** 10, 12 · **Spec:** fase 2, §5.4 (detectado × manual) · **Tela:** sem mudança · **Decidido em 2026-12-10** · **Substitui** a primeira versão desta chore ("deploy idêntico com a branch apagada"), que vira um caso da regra geral.

## O problema

Dois relatos do usuário, mesma causa:

1. **Branch apagada.** O usuário apaga a branch de um serviço na edição manual e refaz o deploy da mesma branch, sem commit novo. Esperava o fluxo completo (a branch volta, o evento é gravado, o ambiente livre vira "em uso", o ticket é preenchido pela branch). Nada acontece.
2. **Ambiente liberado.** O usuário passa um ambiente "em uso" (com branch detectada) para livre e refaz o deploy da mesma branch, no mesmo commit. O ambiente continua livre. Em teste local o usuário passou exatamente por esse fluxo.

**Causa.** `aplicarObservacao` (`packages/shared/src/deploy-apply.ts`) trata "mesma branch e mesmo commit do detectado" como **o mesmo deploy lido de novo** (decisão 7 da [história 10](../fase-2/10-aplicar-observacoes.md)) e devolve `unchanged`, sem olhar a hora. Sem mudança no visível, o deploy não conta para `markInUse`, para o evento nem para o ticket. "Liberar" não apaga as branches dos serviços (`releasedColumns`), então o atalho continua valendo.

Esse atalho existe para a leitura do GitHub e o aviso do pipeline não contarem o mesmo deploy duas vezes. Mas "mesmo commit na mesma branch" é só uma aproximação de "mesmo deploy": um redeploy posterior, para a pessoa que olha o ambiente, é deploy novo.

## Decisões (usuário, 2026-12-10)

1. **Um deploy posterior é deploy novo**, mesmo na mesma branch e no mesmo commit.
2. **Vale para todos os efeitos:** evento no histórico, data visível, `version`, `markInUse` e ticket pela branch. Não só para o status.
3. **Janela de 5 minutos** para decidir se duas fontes diferentes (leitura do GitHub e aviso do pipeline) viram o mesmo deploy.
4. **O caso da branch apagada é absorvido** por esta regra: não há atalho próprio para "serviço sem branch".
5. **O detectado continua guardado na edição manual.** Apagá-lo quebraria o "Restaurar", a linha "Detectado" ao lado do valor manual e a volta automática quando o deploy traz a mesma branch digitada (spec §5.4, história 10).

## A regra

Para um deploy observado com a mesma branch e o mesmo commit (prefixo, como na 07) do detectado guardado:

| Fonte do observado × fonte do detectado | Hora do observado | Resultado |
|---|---|---|
| Mesma (`code`×`code` ou `pipeline`×`pipeline`) | posterior | **Deploy novo**: fluxo completo |
| Mesma | igual ou anterior | `unchanged` |
| Diferentes | a até 5 min do detectado (para mais ou para menos) | **O mesmo deploy**: `unchanged`; o aviso toma o lugar da leitura como fonte, nunca o contrário (como hoje) |
| Diferentes | posterior e a mais de 5 min | **Deploy novo**: fluxo completo |
| Diferentes | anterior e a mais de 5 min | `unchanged` (deploy antigo lido de novo) |

Branch ou commit diferentes seguem o caminho normal: precisa ser mais novo que o detectado (`newer`). Branch acima de 200 caracteres continua não aplicada.

"Deploy novo" significa: o visível recebe a branch e a data, o evento `edited` é gravado, a `version` sobe, `markInUse` roda (se o ambiente está livre e o deploy é posterior a `usageSince`) e o ticket é preenchido pela branch se o ambiente não tem um. Em serviço manual, vale o que já vale: o deploy novo só muda o detectado, salvo vazio ou branch igual à digitada.

## O que muda

- Em `aplicarObservacao`, o atalho do "mesmo deploy" passa a olhar a **fonte** e a **hora**, conforme a tabela. A janela é uma constante nomeada em `packages/shared` (`SAME_DEPLOY_WINDOW_MS`, 5 min).
- Em `ObservationApplier.fillTickets` (`apps/api/src/pipeline-notice/observation-applier.ts`), o ticket pela branch passa a valer para **todo deploy que mudou o visível** do ambiente (branch **ou** data), e não só quando a branch muda. Sem isso, o redeploy da mesma branch gera só a mudança de `deployedAt`, o `fillTickets` sai cedo e o ticket não volta (achado em 2026-12-11). O evento que recebe o ticket passa a ser o último deploy do ambiente que mudou o visível. Serviço manual em que só o detectado mudou continua sem preencher ticket (nada visível mudou). **Refinado na revisão:** a mudança só de data de um deploy **da base** do serviço não pede ticket (branch que muda continua pedindo, como na história 19). Sem isso, o CD que refaz a base de um serviço trazia de volta, num ambiente liberado, o ticket da feature de outro serviço, e o ambiente seguia livre.
- Depois da [chore 12](12-deploy-na-base-nao-marca-em-uso.md) (entregue), `markInUse` não usa mais "o deploy mais novo do ambiente que valeu": o applier guarda o último deploy que valeu de **cada serviço** (`latest`, alimentado pelo `state !== current.get(key)`) e dele deriva `effective`, só com os de branch fora da base. Com a 07, o redeploy da mesma branch passa a entrar em `latest`; conferir que redeploy de feature continua marcando e redeploy da base continua não marcando. **Exceção (revisão):** a troca só da fonte do detectado (o aviso do mesmo deploy que a leitura já contou, dentro da janela) não entra em `latest` (`onlySourceSwapped`); sem isso, o aviso reabriria um ambiente que a pessoa liberou entre a leitura e o aviso.
- Ajuste da decisão 7 e da regra 2 da [história 10](../fase-2/10-aplicar-observacoes.md) (já feito nesta documentação).
- Nada muda no modelo, no contrato nem na tela. Na API, só o gatilho do `fillTickets` acima.

## Por que não vira laço

- O redeploy é um deployment novo no GitHub, com hora posterior, e passa na checagem de "mais novo".
- A leitura repetida do mesmo deployment continua barrada pela deduplicação na gravação (`dedupeKey` por `externalId`, em `deploy-reader.service.ts`) e pela hora igual (não é "mais novo").
- Um deploy mais antigo ou da mesma hora do detectado segue como `unchanged`.

## A conferir antes de implementar

- Como `deployedAt` é derivado em `deploy-reader.service.ts` e na ingestão do aviso (`IngestService`): se a mesma leitura do mesmo deployment sempre traz a mesma hora. Se a hora mudar entre leituras (por exemplo, hora do último status), a regra "mesma fonte, hora posterior" contaria a mesma leitura duas vezes.
- Se o aviso do pipeline reenviado (nova tentativa da action) traz a hora original ou uma nova. Com hora nova, é contado como redeploy.
- A diferença real de horas entre a leitura do GitHub e o aviso do mesmo deploy, nos eventos do teste local do usuário, para confirmar que 5 minutos bastam.

Se alguma conferência mostrar o contrário, parar e voltar ao usuário antes de implementar.

### Resultado das conferências (2026-12-11)

Nenhuma contradiz a história; seguiu-se para a implementação.

1. **`deployedAt` da leitura.** É a hora (`created_at`) do status mais recente do deployment, aceito só se for de sucesso (`github-code-provider.ts`, `successTime`). Um status criado não muda, então a mesma leitura traz a mesma hora; se o status mais recente deixa de ser sucesso, o deploy sai da leitura. Reler o mesmo deployment também é barrado por `dedupeKey` (`externalId`), que nunca reaplica a observação.
2. **`deployedAt` do aviso.** A action não envia a hora (plano de 2026-12-07); a API grava o **minuto do recebimento** (`minuteOf`). A mesma chamada repetida no mesmo minuto cai na mesma observação (`dedupeKey` inclui a hora). Uma nova tentativa da action em **outro minuto** vira observação nova com hora posterior e, da mesma fonte, conta como redeploy, como a história já previa.
3. **Diferença entre leitura e aviso.** No banco local não há par leitura × aviso do mesmo deploy para medir: os pares de mesmo commit (335 s e 395 s) são de ambientes diferentes (`red` × `blue`), e quando os dois chegam ao mesmo ambiente o gêmeo da leitura é removido (`removeCodeTwins`/`isTold`). O aviso sai do mesmo job que fez o deploy e chega em menos de 1 min (`received_at` − `deployed_at` nos 25 avisos locais), então 5 minutos bastam. O limite conhecido abaixo continua valendo.

## Testes (TDD)

Unidade, em `packages/shared/src/__tests__/deploy-apply.test.ts` (junto dos de `aplicarObservacao`):

- Mesma fonte, mesma branch e commit, hora posterior: deploy novo (visível, detectado e mudanças).
- Mesma fonte, mesmo commit, hora igual ou anterior: `unchanged`.
- Fontes diferentes, mesmo commit, dentro de 5 min (hora um pouco posterior e um pouco anterior): `unchanged`, e o aviso toma a fonte do detectado da leitura.
- Fontes diferentes, mesmo commit, posterior e fora da janela: deploy novo.
- Fontes diferentes, mesmo commit, anterior e fora da janela: `unchanged`.
- Serviço sem branch (apagada à mão), deploy idêntico e posterior: recebe a branch (caso 1 do problema).

Integração da API, em `apps/api/test/`:

- Ambiente "em uso" com detectado, liberado, redeploy idêntico posterior lido do GitHub: branch igual, evento gravado, `version` incrementada, ambiente "em uso" de novo, ticket preenchido se faltava (caso 2 do problema).
- Branch apagada pela edição manual, redeploy idêntico lido do GitHub: branch de volta, ambiente "em uso", evento, `version`, ticket.
- Leitura do GitHub seguida do aviso do pipeline do mesmo deploy (a poucos segundos): um evento só, sem reabrir ambiente liberado entre eles.
- Ambiente "em uso" com ticket apagado à mão (branches mantidas), redeploy idêntico posterior: ticket preenchido pela branch, no evento do deploy, e, com conexão de tarefas legível, `ticketsTriedAt` zerado para a consulta trazer título, status e Dev.
- Deploy que muda só a data num serviço manual com branch digitada diferente (só o detectado muda): ticket não é preenchido.

## Limite conhecido

**Leitura de redeploy depois de aviso do mesmo commit é descartada.** `isTold` (`deploy-reader.service.ts`) descarta a leitura cujo commit e ambiente já têm um aviso retido, sem olhar a hora. Em projeto que usa aviso e leitura juntos, um redeploy feito fora do pipeline, no mesmo commit, não chega ao `aplicarObservacao`. Raro; se aparecer, `isTold` passa a considerar a janela de 5 minutos. **Apareceu e foi corrigido na [chore 13](13-leitura-de-redeploy-depois-do-aviso.md)** (`isTold` e `removeCodeTwins` com a janela).

**O ticket apagado à mão volta com o deploy seguinte que mude branch ou data de um serviço** se as branches dos serviços (fora da base) ainda apontam para um ticket: é a decisão 2 desta chore. Um redeploy só da data da base não o traz de volta. Para o ambiente ficar sem ticket de propósito, é preciso mudar ou apagar as branches (ou usar "Liberar").

**Deploy atrasado preenche o ticket sem marcar "em uso".** Um deploy de feature com data nova, mas anterior ao `usageSince` de um ambiente liberado, preenche o ticket e não volta o ambiente a "em uso" (`deployMarcaEmUso` olha a data). Já valia para mudança de branch (história 19) e agora vale também para a data. Raro.

Fontes diferentes com o mesmo commit e a mais de 5 minutos de distância contam como deploy novo. Um aviso do pipeline que chega depois de mais de 5 minutos da leitura do mesmo deploy (pipeline muito lento) gera um segundo evento. Raro e inofensivo; se a conferência acima mostrar o contrário, a janela sobe. A "mesma branch em dois ambientes" não é tratada aqui: cada ambiente é avaliado sozinho.

**Dev apagado à mão não volta com o redeploy.** Regra da consulta do ticket (`aplicarResponsavel`, `packages/shared/src/dev-detected.ts`): Dev vazio de origem manual só segue o gerenciador quando o responsável muda em relação ao detectado guardado. Apagar o Dev na edição mantém o detectado; o responsável igual não o traz de volta ("Restaurar" traz). Depois de **Liberar**, o detectado também é limpo (`releasedColumns`), e o Dev volta na consulta seguinte ao ticket preenchido. Fora do escopo desta chore.

## Critérios de aceite

- [x] Redeploy da mesma branch e commit, posterior ao detectado, gera o fluxo completo, em ambiente liberado e em serviço sem branch.
- [x] A leitura do GitHub e o aviso do pipeline do mesmo deploy, a até 5 minutos um do outro, contam como um deploy só (sem evento duplicado e sem reabrir o ambiente).
- [x] Ambiente sem ticket recebe o ticket pela branch também num redeploy idêntico (só a data muda).
- [x] O detectado não é apagado pela edição manual; "Restaurar" continua funcionando.
- [x] A decisão 7 e a regra 2 da história 10 registram a regra nova.
- [x] Portões verdes e parecer do revisor (segunda revisão: aprovado).

## Plano de implementação

1. Fazer as conferências acima (leitura do código e dos eventos do teste local) e registrar o resultado nesta história.
2. Testes de unidade falhando em `packages/shared`.
3. Ajustar o atalho em `deploy-apply.ts` com `SAME_DEPLOY_WINDOW_MS`; testes passando.
4. Testes de integração da API falhando (liberado, branch apagada, ticket apagado à mão); ajustar o gatilho do `fillTickets` para "o visível mudou"; testes passando.
5. `pnpm gates`, revisor, PR `fix(fase 2): redeploy da mesma branch e commit é deploy novo`.

Todos os passos feitos em 2026-12-11 (conferências, testes de unidade e integração, ajuste do `fillTickets`, duas revisões, PR).
