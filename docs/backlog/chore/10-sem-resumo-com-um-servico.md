# Chore 10 — Sem resumo "1/1 alinhado" quando o ambiente tem um só serviço

**Estado:** a implementar · **Decidido em 2026-12-10: opção B** · **Branch:** `fix/f2-sem-resumo-com-um-servico` · **Depende de:** fase 1: 07; fase 2: 04 · **Spec:** fase 1, §consistência de branches · **Tela:** alterada (card do board e seção "Serviços" do drawer) · **Origem:** relato do usuário em 2026-12-10

## O problema

Com um serviço só, o card mostra o campo "Serviços: ✓ 1/1 alinhado" e o drawer mostra o mesmo resumo no título da seção "Serviços", mais o ícone de "alinhado" na linha do serviço. Não há o que comparar: um serviço sozinho nunca diverge. O texto é ruído.

## Como está hoje

- A API devolve `consistency: { total, alinhados, divergentes }` quando a validação do projeto está ligada e `total > 0` (`apps/api/src/environments/environment-view.ts`, linha 174).
- `ConsistencyLabel` escreve o resumo e já trata o singular "1/1 alinhado" (`apps/web/src/features/board/components/ConsistencyLabel.tsx`). O card o põe no campo "Serviços" (`EnvCard.tsx`) e o drawer no `summary` da seção (`ServicesTable.tsx`).
- O desenho previu isso de propósito: `docs/design/docs/SCREENS.md`, "Textos de consistência", diz `(com um só serviço, "1/1 alinhado")`, e `App-Board-Variacoes.html` tem o exemplo. Esta chore **muda essa decisão de design**, por pedido do usuário.

## Decisão (usuário, 2026-12-10)

**Opção B.** `consistency` é `null` com `total <= 1`. O resumo do card, o do drawer e a coluna do ícone somem juntos.

## Opções consideradas

- **A. Só no front (descartada).** O card e o resumo do drawer não aparecem com `total === 1`. A coluna do ícone "alinhado" na linha do serviço continua. Mudança pequena e sem efeito no contrato da API.
- **B. Na API (escolhida).** `consistency` passa a ser `null` com `total <= 1` ("não há o que validar"). Com isso somem de uma vez o campo do card, o resumo do drawer, a coluna do ícone e a frase de divergência (que já não existe com um serviço). Muda o contrato descrito na história 07 da fase 1 ("null se desligada ou total 0" vira "ou total até 1"), mas o front não precisa de lógica nova, porque já sabe lidar com `consistency: null`.

## Pontos já decididos

1. A coluna do ícone na linha do serviço também some (consequência da B).
2. Com a validação do projeto ligada e **zero** serviços, o comportamento atual (`null`) não muda.

## O que muda

- `environment-view.ts`: `total > 0` vira `total > 1`.
- Testes de integração que esperam `total: 1` (`apps/api/test/board.int-spec.ts`, linha 209, e `environment-edit.int-spec.ts`, linha 550) passam a esperar `consistency: null`.
- `docs/design/docs/SCREENS.md` ("Textos de consistência"): tirar o trecho "com um só serviço, '1/1 alinhado'" e registrar que com um só serviço não há resumo. `docs/design/screens/App-Board-Variacoes.html`: tirar o exemplo "1/1".
- `docs/backlog/fase-1/07-board-e-drawer.md`: ajustar a linha do contrato (`null` se desligada ou total até 1).
- `ConsistencyLabel` mantém o singular "1/1 alinhado" só se o componente ainda puder receber `total: 1` (na B nunca recebe); decidir na implementação se o ramo sai, para não deixar código morto.

## Testes (TDD)

- Integração da API: ambiente com um serviço e validação ligada devolve `consistency: null`; com dois serviços alinhados continua `{ total: 2, alinhados: 2, divergentes: [] }`.
- Web: o card de um ambiente de um serviço não tem o campo "Serviços"; o drawer não tem resumo nem coluna de consistência.

## Critérios de aceite

- [ ] Ambiente com um só serviço não mostra "1/1 alinhado" no card nem no drawer.
- [ ] Com dois ou mais serviços nada muda.
- [ ] `SCREENS.md`, o HTML de variações e a história 07 da fase 1 refletem a regra.
- [ ] Portões verdes e parecer do revisor.

## Plano de implementação

1. Testes de integração falhando em `apps/api/test/` (um serviço devolve `consistency: null`; dois alinhados continuam como hoje) e ajuste dos que esperavam `total: 1`.
2. `total > 1` em `environment-view.ts`; testes passando.
3. Testes web: card e drawer sem resumo nem coluna com `consistency: null`; remover do `ConsistencyLabel` o ramo do singular se ficar morto.
4. Ajustar `SCREENS.md`, `App-Board-Variacoes.html` e a história 07 da fase 1.
5. `pnpm gates`, revisor, PR `fix(fase 2): sem resumo de consistência com um só serviço`. Mudança visual pequena (remoção de texto), sem token novo: não volta para aprovação de identidade visual.
