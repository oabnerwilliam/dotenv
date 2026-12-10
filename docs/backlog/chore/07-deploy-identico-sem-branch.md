# Fix 07 — Deploy idêntico ao detectado, com a branch apagada

**Estado:** a implementar · **Branch:** `fix/f2-deploy-identico-sem-branch` · **Depende de:** 10, 12 · **Spec:** fase 2, §5.4 (detectado × manual) · **Tela:** sem mudança · **Decidido em 2026-12-10**

## O problema

O usuário apaga a branch de um serviço na edição manual e refaz o deploy da mesma branch, sem commit novo. Esperava o fluxo completo (a branch volta, o evento é gravado, o ambiente livre vira "em uso", o ticket é preenchido pela branch). Nada acontece.

**Causa.** A edição manual grava só `branch`, `deployedAt` e `branchOrigin: manual`; o **detectado** (branch, data, commit e fonte) continua guardado, como a spec pede. Quando o deploy chega, `aplicarObservacao` (`packages/shared/src/deploy-apply.ts`) acha a mesma branch e o mesmo commit do detectado e devolve `unchanged`: o deploy conta como "o mesmo deploy lido de novo" (decisão 7 da [história 10](../fase-2/10-aplicar-observacoes.md)). Sem mudança no visível, o deploy não conta como válido para `markInUse`, para o evento e para o ticket.

Essa regra existe para a leitura do GitHub e o aviso do pipeline não contarem o mesmo deploy duas vezes. Ela não deveria valer quando o serviço não mostra branch nenhuma: para quem olha o ambiente, o deploy é novidade.

## Decisões (usuário, 2026-12-10)

1. **O detectado continua guardado na edição manual.** Apagá-lo quebraria o "Restaurar", a linha "Detectado" ao lado do valor manual e a volta automática quando o deploy traz a mesma branch digitada (spec §5.4, história 10).
2. **"Sem branch" é a branch do serviço vazia**, mesmo que a data de deploy ainda esteja preenchida.

## O que muda

- Em `aplicarObservacao`, o atalho do "mesmo deploy" só vale quando o serviço tem branch visível. Com a branch vazia, o deploy segue o caminho normal: precisa ser **mais novo** que o detectado (`newer`) e, por o serviço estar sem branch, ele recebe o deploy (`followsSource`).
- Daí vem o fluxo completo: o visível volta, o evento `edited` é gravado, a `version` sobe, `markInUse` roda (se o ambiente está livre e o deploy é posterior a `usageSince`) e o ticket é preenchido pela branch se o ambiente não tem um.
- Nada muda no modelo, na API, no contrato nem na tela.

## Por que não vira laço

- O redeploy é um deployment novo no GitHub, com hora posterior, e passa na checagem de "mais novo".
- A leitura repetida do mesmo deployment continua barrada pela deduplicação na gravação (`dedupeKey` por `externalId`, em `deploy-reader.service.ts`).
- Um deploy mais antigo ou da mesma hora do detectado segue como `unchanged`.

## Testes (TDD)

Unidade, em `packages/shared/src/__tests__/` (junto dos de `aplicarObservacao`):

- Branch vazia, detectado igual ao deploy observado, deploy mais novo: o visível recebe a branch e há mudanças.
- Branch preenchida (manual ou automática), deploy idêntico ao detectado: continua `unchanged`.
- Branch vazia, deploy idêntico e **não** mais novo (mesma hora ou anterior): continua `unchanged`.

Integração da API, em `apps/api/test/`: ambiente livre com detectado, branch apagada pela edição, redeploy idêntico lido do GitHub. Esperado: branch de volta, ambiente "em uso", evento gravado, `version` incrementada, ticket preenchido se faltava.

## Limite conhecido

Com a branch vazia, o aviso do pipeline que chega **depois** da leitura do GitHub para o mesmo deploy, com hora mais nova que a do detectado, conta como deploy novo e gera um segundo evento. Só acontece se a branch for apagada entre a leitura e o aviso: **raro e inofensivo, descartado** (registrar no comentário do PR).

## Critérios de aceite

- [ ] Serviço sem branch recebe um deploy idêntico ao detectado, desde que mais novo, e gera o fluxo completo.
- [ ] Serviço com branch continua tratando o mesmo commit na mesma branch como o mesmo deploy (sem evento, sem data nova).
- [ ] O detectado não é apagado pela edição manual; "Restaurar" continua funcionando.
- [ ] A decisão 7 da história 10 foi ajustada para registrar a exceção.
- [ ] Portões verdes e parecer do revisor.

## Plano de implementação

1. Testes de unidade falhando em `packages/shared`.
2. Ajustar o atalho em `deploy-apply.ts`; testes passando.
3. Teste de integração da API.
4. Ajustar a decisão 7 em `docs/backlog/fase-2/10-aplicar-observacoes.md`.
5. `pnpm gates`, revisor, PR `fix(fase 2): deploy idêntico gera o fluxo quando o serviço está sem branch`.
