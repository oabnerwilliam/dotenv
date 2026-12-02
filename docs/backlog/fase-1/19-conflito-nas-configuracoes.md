# 19 — Aviso de conflito nas Configurações

**Estado:** a fazer · **Depende de:** 08 · **Spec:** §6, §8 · **Origem:** história 06 (revisão), decidido na revisão das pendências de 2026-12-01

Como membro, quero ser avisado quando outra pessoa mudou o que estou editando, para não apagar a mudança dela.

## Problema
Um formulário aberto antes da mudança de outra pessoa grava o valor antigo ao salvar (regras e modais de serviço e ambiente, em `apps/web/src/features/settings/`). Vale a última gravação.

## Critérios de aceite
- [ ] Salvar regras, serviço ou ambiente alterado por outra pessoa depois da abertura do formulário é recusado com aviso, sem sobrescrever.
- [ ] O que foi digitado fica preservado até a pessoa decidir recarregar.
- [ ] O aviso segue o da edição do ambiente (história 08).

## Plano de implementação
A escrever pelo `planejador`, depois da história 08.
