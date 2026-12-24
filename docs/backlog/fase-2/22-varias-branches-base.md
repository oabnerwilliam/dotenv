# 22 — Várias branches base por serviço

**Estado:** a planejar · **Branch:** `feat/f2-22-varias-branches-base` · **Depende de:** 04, 09 · **Sem ordem fixa** · **Spec:** fase 2 §7 (consistência de branches); **muda uma regra da história 04** · **ADR:** [0007](../../adr/0007-varias-branches-base-por-servico.md) · **Tela:** alterada (formulário de serviço: Branch base vira lista)

Como pessoa da equipe, quero declarar mais de uma branch base para um serviço (por exemplo `main` e `master`), para que um serviço mantido à mão numa delas não apareça como divergente.

Achado em 2026-12-09: três serviços foram deployados para outra branch pelo aviso do pipeline e o quarto, sem pipeline, foi posto à mão em `master`. A base dele era `main`; a comparação é por texto exato, então `master` virou uma "branch própria" fora do grupo dos outros três e a divergência persistiu.

## O que a história faz

1. A **Branch base** do serviço passa a ser uma **lista** de nomes. O serviço que está em qualquer uma delas é neutro e nunca diverge, como hoje com a base única.
2. A importação (história 09) continua sugerindo o padrão do repositório como primeira base.
3. A migração leva o valor atual para o primeiro item da lista; nada muda para quem não editar.

## Decisões do usuário (2026-12-09)

1. **Lista de bases por serviço**, e não só orientar a mudar a base única.
2. **O "Restaurar" do valor detectado fica como está.** O detectado ao lado do manual é referência (spec fase 2 §5.4) e não afeta a divergência.

## Decisões em aberto (para o planejamento)

- Limite de itens da lista e de tamanho de cada nome (as regras de `BRANCH_MAX` e do formulário de serviço servem de modelo).
- Qual base conta como "a" branch principal no que hoje usa `branchBase` como valor único (ex.: importação, regras futuras do tipo Base). Proposta: a primeira da lista.
- Como o formulário mostra a lista (chips com adicionar e remover, como as listas de status da história 12).
- Contrato e migração: coluna de texto único para `text[]` ou tabela própria.

## Critérios de aceite (rascunho)

- [ ] Serviço com bases `main` e `master`, estando em `master`, não diverge e conta como alinhado.
- [ ] Os dois serviços de um ambiente em bases diferentes da lista continuam neutros.
- [ ] Migração mantém o valor atual como primeiro item; teste da migração.
- [ ] Teste de `analisarBranches` com várias bases.
- [ ] A spec da fase 2 e a história 04 apontam para esta história.

## Vindo da história 12 (2026-12-10)

- A liberação pelo PR mesclado (`MergeReleaseService`) compara o PR com `baseBranch` (única) e passa `baseBranches: [base]` para `mergeLibera`, que já aceita lista. Trocar pela lista do serviço, e conferir o teste "PR mesclado em outra branch".
- O mesmo vale para "serviço na própria base é neutro" no mesmo serviço (`branch === service.baseBranch`).

## Vindo da chore 12 (2026-12-11)

- O status automático ([chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md)) passa `baseBranches: [service.baseBranch]` para `deployMarcaEmUso` (que já aceita lista), mas o filtro que monta `effective` em `ObservationApplier.apply` e o `latest` comparam `observation.branch === baseBranch`. Trocar pela lista do serviço, para o filtro e a regra não divergirem.

## Vindo da história 28 (2026-12-23)

- A liberação pelo PR guarda a última branch de feature de cada serviço ([ADR 0017](../../adr/0017-liberacao-pelo-pr-lembra-a-branch-de-feature.md)). Com várias bases, "fora da base" e `branchDoPr` precisam conferir a lista inteira.
