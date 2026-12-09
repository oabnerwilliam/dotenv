# 13 — Sync na interface

**Estado:** a planejar · **Branch:** `feat/f2-13-sync-na-interface` · **Depende de:** 07, 10, 11 · **Spec:** fase 2, §5.4 e §9 · **Tela:** alterada (board e drawer)

Direcionamento. O plano é escrito quando chegar a vez da história.

Como membro, quero ver quando e de onde cada dado veio e se a leitura está falhando, para saber se confio no que o board mostra.

## Direção

- Indicador e erro de sync no board e no drawer (leitura de deploys e consulta de tickets já guardam o último erro).
- Estado vazio do board com atalho para "Importar".
- Origem visível de cada dado (código, tarefas, pipeline, manual) e "Restaurar" onde houver valor detectado.

## A ver no planejamento

Pendências marcadas para esta história em `pendencias.md`: ticket salvo com a plataforma fora do ar mostra "não conferido"; primeira leitura que grava um evento por estado intermediário; consulta de tickets que espera o intervalo inteiro depois de um deploy.
