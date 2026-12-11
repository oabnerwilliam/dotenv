# 26 — Liga/desliga das automações por projeto

**Estado:** a planejar · **Branch:** `feat/f2-26-liga-desliga-das-automacoes` · **Depende de:** chore 07; nav 02 (Configurações em subpáginas) · **Spec:** fase 2, §5 (status automático), história 19 (ticket pela branch), história 20 (Dev pelo ticket) · **Tela:** nova (subpágina em Configurações) · **Decidido em 2026-12-11** (era pendência)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como admin de um projeto, quero ligar ou desligar as automações que preenchem o ambiente sozinhas, para a equipe que prefere controlar algo à mão não ter que desfazer o que o sistema fez.

## Direção

- **Três opções por projeto**, todas **ligadas por padrão** (o comportamento de hoje não muda para ninguém):
  1. Deploy passa o ambiente livre para "em uso" (`markInUse`, `deployMarcaEmUso`).
  2. Preencher o ticket pela branch deployada (`fillTickets`, `ticketParaPreencher`).
  3. Dev segue o responsável do ticket no gerenciador (`aplicarResponsavel`).
- Por **projeto**, não por ambiente.
- Uma coluna por opção no projeto, campo no contrato (`packages/shared`), subpágina em Configurações (passo de design).
- **Ficam fixas** (garantem dados consistentes): só deploy mais novo muda o detectado; deploy anterior à liberação não reabre o ambiente; não sobrescrever o que alguém digitou; não marcar "em uso" um ambiente reservado ou bloqueado; limite de 200 caracteres da branch.
- A janela do "mesmo deploy" (`SAME_DEPLOY_WINDOW_MS`, chore 07) só vira opção se os dados reais mostrarem que varia entre projetos.

## A ver no planejamento

- Quem altera: só admin, como as Regras de liberação (2026-12-10)?
- O que acontece com o que a automação já preencheu quando ela é desligada (provavelmente nada: só para de agir dali em diante).
- Desligar o Dev pelo gerenciador: o detectado continua sendo guardado (para "Restaurar")?
- Interação com a 25 (ticket na passagem de reservado para "em uso") e com a 21 ("em uso exige Dev").
- Lista de branches que não marcam "em uso" (`develop`, `release/*`): ficou de fora; só se uma equipe pedir.
