# ADR 0018 — O Build aproveita o CI do PR

**Estado:** aceita (chore 19) · **Data:** 2026-12-24 · **Altera:** [ADR 0011](0011-deploy-por-botao.md), item 1

## Contexto

O Build só aceitava o CI do push na `main`, que leva uns 20 minutos e, com o PR em dia, testa o mesmo código que o CI do PR acabou de testar (conferido nos PRs #145, #147, #148 e #149).

## Decisão

O Build confere o commit da `main` nesta ordem (`infra/producao/conferir-ci.mjs`):

1. Se o CI da `main` já terminou, só ele decide: verde passa, o resto recusa.
2. Se não terminou, passa quando o commit é o merge de um PR para a `main`, a árvore do git dele é igual à do último commit do PR e o CI do PR nesse commit está verde.
3. Senão, recusa.

Árvore igual quer dizer que todos os arquivos são idênticos. Se o PR estava desatualizado em relação à `main`, as árvores diferem e vale a espera.

## Alternativas descartadas

- Uma caixa no Build para publicar sem conferir o CI: levaria código não testado à produção, e voltar a versão não desfaz migração.
- Só acelerar o CI: a repetição depois do merge continuaria.

## Consequências

- O Build pode terminar antes do CI da `main`. Se este falhar depois (teste instável, ou vulnerabilidade publicada nesse intervalo), a versão pode já estar em produção.
- O trabalho `conferir` passa a ter permissão de leitura do código e dos PRs, além das execuções.
