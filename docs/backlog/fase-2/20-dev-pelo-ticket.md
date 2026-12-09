# 20 — Dev pelo ticket e combobox de Dev e QA

**Estado:** a planejar · **Branch:** `feat/f2-20-dev-pelo-ticket` · **Depende de:** 11, 19 · **Vem antes da 21** (a regra "em uso exige Dev" fica mais leve com o Dev já preenchido) · **Spec:** fase 1 §6 (origem de cada dado); fase 2 §5.4 (detectado × manual) · **Tela:** alterada (Editar e Reservar: campos Dev e QA; drawer: origem das pessoas)

Como pessoa da equipe, quero que o Dev do ambiente venha do responsável do ticket no gerenciador de tarefas, e escolher Dev e QA numa lista pesquisável, para não digitar o nome à mão.

Pedido do usuário em 2026-12-09.

## O que a história faz

1. **Dev pelo ticket.** Quando o ambiente tem ticket ligado ao gerenciador (origem `tracker`), a consulta periódica da história 11 também lê o responsável (`assignee`) do ticket e o grava como Dev. O adaptador do Jira já devolve o `assignee` em `TicketInfo`.
2. **Nunca sobrescreve o manual.** Dev digitado ou escolhido à mão fica como está. O valor detectado é guardado à parte e a tela mostra os dois com "Restaurar", como nos deploys (spec fase 2 §5.4).
3. **Combobox em Dev e QA** na edição (e em Reservar, se ele tiver os campos): troca o `datalist` do navegador por um combobox acessível (padrão ARIA 1.2, o mesmo do ticket), com a lista dos membros e texto livre sempre válido.

## Decisões do usuário (2026-12-09)

1. **Só o Dev agora.** O QA fica fora: depende de ler a subtask de homologação do ticket, que muda de projeto para projeto no Jira. Registrado em `pendencias.md`.
2. **O combobox entra junto**, porque a história mexe nos mesmos campos. A história 08 da fase 1 já previa trocar o `datalist` se ele incomodasse.

## Decisões em aberto (para o planejamento)

- **Origem por campo.** Hoje Dev e QA guardam origem `manual` sem lugar para o valor detectado. A spec da fase 1 prevê a origem por dado; falta o modelo (colunas `devOrigin` e `devDetected`, como nos deploys).
- **Nome da plataforma × nome do membro.** O `assignee` vem como nome de exibição do Jira. Gravar como texto, ou tentar casar com um membro da equipe (por nome ou e-mail)?
- **Ticket sem responsável** (`assignee` nulo): limpa o Dev detectado ou mantém o último?
- **Mudança de responsável no Jira** com Dev em origem `tracker`: atualiza e grava evento "Editado" com origem Tarefas (como título e status na 11).

## Fora de escopo

QA pelo ticket; webhooks; regra "em uso exige Dev" (história 21).
