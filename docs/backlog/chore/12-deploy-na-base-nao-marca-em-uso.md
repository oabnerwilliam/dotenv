# Fix 12 — Deploy na branch base não marca o ambiente "em uso"

**Estado:** concluída (especificado e entregue em 2026-12-11, [PR #99](https://github.com/oabnerwilliam/dotenv/pull/99)) · **Branch:** `fix/f2-deploy-na-base-nao-marca-em-uso` · **Depende de:** fase 2: 10, 12 · **Spec:** fase 2, §8 ("Status automático") · **Tela:** sem mudança · **Origem:** relato do usuário em 2026-12-11

## O problema

Um deploy num ambiente **livre** passa o ambiente para "em uso" mesmo quando a branch deployada é a **branch base** do serviço (por exemplo `main`). No teste do usuário, um aviso do pipeline com a base num ambiente livre o marcou "em uso".

Deploy da base não é ninguém usando o ambiente: é o ambiente voltando ao estado neutro (ou um deploy de rotina). Marcar "em uso" obriga alguém a liberar à mão um ambiente que ninguém pegou.

## Como está hoje

- `deployMarcaEmUso(environment, deployedAt)` (`packages/shared/src/auto-rules.ts`) olha só o status (livre) e a data (depois de `usageSince`). Não recebe a branch.
- `ObservationApplier.markInUse` (`apps/api/src/pipeline-notice/observation-applier.ts`) usa `effective`: o deploy **mais novo** de cada ambiente que mudou o visível ou o detectado na rodada. A consulta dos serviços em `apply` lê só `id` e `name`, sem a `baseBranch`.
- A spec (fase 2, §8) diz "um deploy observado num ambiente livre passa o `uso` para 'em uso'", sem exceção. **A spec muda** (decisão do usuário, 2026-12-11).
- O ticket pela branch já ignora a base (`ticketsDasBranches` pula `branch === branchBase`). A consistência também a trata como neutra (história 04).

## Decisão (usuário, 2026-12-11)

**Só deploy de branch fora da base marca o ambiente "em uso".** Deploy na base atualiza branch e data, como qualquer deploy, e o ambiente continua livre.

### Detalhes definidos na especificação

1. **Conta a branch deployada, não o estado do ambiente.** "Liberar" preserva as branches, então um ambiente livre pode ter um serviço ainda numa branch de feature, sobra do uso anterior. Um deploy da base em outro serviço não o marca "em uso". Só a branch do próprio deploy decide.
2. **Rodada com vários deploys:** o ambiente passa a "em uso" se **algum** deploy que valeu na rodada (mudou o visível ou o detectado) é de branch fora da base **e** é posterior a `usageSince`. A origem e o `usageSince` gravados são os do **mais novo** desses deploys, não os do deploy da base.
3. **Comparação por texto exato** com a `baseBranch` do serviço, como na consistência. Quando a [história 22](../fase-2/22-varias-branches-base.md) transformar a base numa lista, a regra passa a valer para qualquer base da lista: a função já recebe uma lista.
4. **Ambiente já "em uso":** nada muda. Deploy da base **não libera** (a liberação continua sendo à mão ou pelas regras da história 12).
5. **Regra fixa**, não é uma das opções da [história 26](../fase-2/26-liga-desliga-das-automacoes.md). Com `autoMarkInUse` desligado, nenhum deploy marca; ligado, só os de fora da base.
6. **Vale o último deploy de cada serviço** (decisão do usuário na revisão, 2026-12-11). Se, na mesma rodada, um serviço teve um deploy de feature e depois um da base, ele terminou na base e não conta para marcar. O item 2 passa a ser lido assim: o ambiente passa a "em uso" se **algum serviço terminou a rodada** numa branch fora da base, com o deploy posterior a `usageSince`; a origem e o `usageSince` são os do mais novo desses.

## O que muda

- `packages/shared/src/auto-rules.ts`: `deployMarcaEmUso` recebe a branch deployada e as bases do serviço:
  ```ts
  export function deployMarcaEmUso(
    environment: { usage: 'free' | 'in_use'; status: EnvStatus; usageSince: string },
    deploy: { deployedAt: string; branch: string; baseBranches: readonly string[] },
  ): boolean;
  ```
  Devolve `false` se `baseBranches.includes(branch)`; o resto da regra fica igual. Atualizar o comentário.
- `observation-applier.ts`:
  - a consulta dos serviços lê também `baseBranch`;
  - `effective` passa a guardar, por ambiente, o mais novo entre os últimos deploys de cada serviço que valeram **e** são de fora da base (itens 2 e 6), junto com a base do serviço;
  - `markInUse` passa `{ deployedAt, branch, baseBranches: [baseBranch] }`.
  - O comentário do topo passa a dizer "um deploy novo de branch fora da base".
- Spec fase 2, §8, "Status automático": "Um deploy observado de branch **fora da base do serviço**, num ambiente livre, passa o `uso` para 'em uso'. Deploy na base só atualiza branch e data."
- A [chore 07](07-redeploy-e-mesmo-deploy.md) (entregue depois, [PR #101](https://github.com/oabnerwilliam/dotenv/pull/101)) mexeu na mesma decisão de "o deploy valeu": o redeploy da mesma branch passou a entrar em `latest`, e a troca só da fonte do detectado (`onlySourceSwapped`) não entra. Depois da entrega desta, o applier guarda o último deploy que valeu de cada serviço (`latest`) e deriva `effective` dele; a 07 muda **se** um deploy valeu (o `state !== current.get(key)` que alimenta `latest`). Quem vier depois ajusta o que a outra deixou; as regras não conflitam (a 07 decide **se** o deploy valeu; esta decide **se** ele marca "em uso").

## Testes (TDD)

- Unidade (`packages/shared/src/__tests__/auto-rules.test.ts`):
  - livre + deploy na base: `false`;
  - livre + deploy fora da base, depois de `usageSince`: `true`;
  - base numa lista com duas: qualquer uma dá `false`;
  - os casos atuais (reservado, bloqueado, em uso, deploy antigo, data inválida) continuam `false`.
- Integração (`apps/api/test/pipeline-notice.int-spec.ts`):
  - aviso com a base num ambiente livre: branch e data mudam, ambiente continua livre, o evento não tem mudança de uso;
  - aviso com branch de feature: "em uso", como hoje;
  - uma rodada com dois serviços, um na base e outro em feature: "em uso", com origem e `usageSince` do deploy da feature. O aviso do pipeline traz um deploy por chamada, então esse caso (e o do item 6, mesmo serviço com feature e depois base) está em `apps/api/test/deploy-reader.int-spec.ts`, na leitura da plataforma de código;
  - ambiente livre com um serviço em feature (sobra de antes do Liberar) e deploy da base em outro serviço: continua livre.
- Conferir os testes atuais que deployam a `main` (ou a base) e esperam "em uso": passam a usar uma branch de feature. Os que verificam "em uso" pela leitura de deploys (`deploy-reader`, `merge-release`) também.

## Critérios de aceite

- [x] Deploy da base num ambiente livre não o marca "em uso", pelo aviso do pipeline e pela leitura da plataforma de código.
- [x] Deploy de branch fora da base continua marcando, como hoje.
- [x] Spec fase 2, §8, atualizada.
- [x] Portões verdes e parecer do revisor.

## Plano de implementação

1. ✔ Testes de unidade falhando; nova assinatura de `deployMarcaEmUso`; testes passando. Commit `fix(shared): deploy na base não marca em uso`.
2. ✔ Testes de integração falhando; `baseBranch` na consulta, `effective` com o critério novo, chamada nova; ajustar os testes antigos que deployavam a base esperando "em uso"; testes passando. Commit `fix(api): só deploy fora da base marca o ambiente em uso`.
3. ✔ Spec §8 e comentários. Commit `docs(fase 2): status automático ignora a branch base`.
4. ✔ `pnpm gates` com `e2e/pipeline-notice.spec.ts` e `e2e/deploy-apply.spec.ts` (conferir se algum e2e deploya a base esperando "em uso"); revisor; PR `fix(fase 2): deploy na branch base não marca o ambiente em uso`.
