# 0007 — Várias branches base por serviço

**Estado:** aceita (2026-12-09) · **História:** fase 2, 22

## Contexto

`analisarBranches` ([consistency.ts](../../packages/shared/src/consistency.ts)) trata como neutro o serviço que está **exatamente** na `baseBranch` dele, hoje um único texto (padrão `main`). Um serviço mantido à mão em outra branch principal (`master`, `develop`) vira uma "branch própria" e aparece como divergente, mesmo estando alinhado de verdade. Aconteceu no teste de 2026-12-09, num serviço sem chamada de pipeline.

## Decisão

A base do serviço passa a ser uma **lista** de nomes. Estar em qualquer um deles torna o serviço neutro. A comparação continua sendo por texto exato, sem curinga.

## Alternativas descartadas

- **Manter a base única e orientar a mudá-la** (só uma dica no formulário): resolve um caso, mas não o repositório que usa dois nomes ao longo do tempo (migração `master` → `main`).
- **Lista fixa de nomes neutros no projeto** (`main`, `master`, `develop`): esconderia divergência real quando uma equipe usa `develop` como branch de feature.
- **"Ignorar" o detectado** para dispensar o aviso: mexe na regra de valor manual × detectado (spec fase 2 §5.4) e não toca na causa, que é a comparação da base.

## Consequências

- A regra da história 04 ("na própria base nunca diverge") passa a valer para qualquer base da lista.
- Migração: o valor atual vira o primeiro item. Código que usa a base como valor único (importação, regras futuras do tipo Base) usa o primeiro item.
- O formulário de serviço troca o campo único por uma lista.
