# 20 — Dev pelo ticket e combobox de Dev e QA

**Estado:** concluída · **Branch:** `feat/f2-20-dev-pelo-ticket` · **Depende de:** 11, 19 · **Vem antes da 21** (a regra "em uso exige Dev" fica mais leve com o Dev já preenchido) · **Spec:** fase 1 §6 (origem de cada dado); fase 2 §5.4 (detectado × manual) · **Tela:** alterada (Editar e Reservar: campos Dev e QA; drawer: origem das pessoas)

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

## Plano (decidido na sessão autônoma, 2026-12-09)

Decisões das pontas em aberto:

- **Modelo.** Uma coluna nova, `environments.dev_detected` (texto). A origem do Dev continua em `dev_origin`; o detectado só vem do gerenciador, então não precisa de `devDetectedOrigin`. A view ganha `devDetected`.
- **Texto, sem casar com membro.** O `assignee` é gravado como o Jira o devolve (nome de exibição, limpo por `platformText`). Casar com membro por nome erraria com homônimos e o Dev já é texto livre.
- **Regra da consulta** (só ambientes com ticket em `tracker`): o detectado sempre acompanha o responsável. O Dev visível acompanha junto quando a origem é `tracker`, ou quando está vazio na origem `manual` **e** o responsável mudou desde o último detectado (quem apagou o Dev à mão não o vê voltar). Dev manual preenchido nunca é tocado.
- **Ticket sem responsável:** o detectado vai a vazio, e o Dev em origem `tracker` também (segue o ticket). Gera evento "Editado" com origem Tarefas.
- **Evento e versão:** mudança do Dev visível grava "Editado" (`dev`) e sobe a `version`; só o detectado mudando sobe a `version` sem evento (a tela mostra o detectado).
- **Editar:** mudar o Dev passa a origem para `manual`, a não ser que o novo nome seja igual ao detectado (aí volta a `tracker`). Quando o ticket deixa de seguir o gerenciador, o Dev `tracker` vira `manual` (mantém o nome) e o detectado é apagado. Liberar apaga o detectado.
- **Restaurar:** `POST environments/:env/dev/restore` (`{ version }`), o mesmo desenho do restaurar de serviço; o Dev volta ao detectado, origem `tracker`, evento "Editado" do usuário. Aparece no drawer quando o Dev é manual e difere do detectado.
- **Combobox.** Componente `PersonField` (ARIA 1.2: `role=combobox`, `aria-activedescendant`, lista filtrada pelo texto, texto livre sempre válido) usado em Dev e QA da edição. Reservar não tem esses campos, então não muda.

Passos:

1. [x] Migração + schema Prisma (`dev_detected`); `releasedColumns` limpa.
2. [x] `@env/shared`: `devDetected` na view, `restoreDevSchema`, `devDetectedDiffers`.
3. [x] API: view; consulta periódica; edição; restaurar (teste de integração em cada).
4. [x] Web: `PersonField`; drawer mostra o detectado com "Restaurar".
5. [x] `pnpm gates`, conferência no navegador, revisor, PR e merge.

Destino das sugestões da revisão:

- Troca de ticket na edição com Dev `tracker` mostrava o Dev do ticket anterior: **corrigido no PR** (o detectado é esquecido e o Dev que o seguia é esvaziado até a consulta ler o novo).
- Opção ativa do combobox fora da vista: **corrigido no PR** (`scrollIntoView`).
- Restaurar o Dev grava por `id` sem `version`, igual ao restaurar de serviço, sob a trava do projeto: **descartado** (mesmo padrão).
- Dev manual que passa a ser igual ao detectado sem a pessoa editar fica manual (Restaurar some): **descartado**, caso raro e inofensivo.
- A lista do combobox abre ao focar, então o Esc com o campo vazio fecha a lista antes do modal: **descartado**, é o comportamento do campo de ticket.

## Fora de escopo

QA pelo ticket; webhooks; regra "em uso exige Dev" (história 21).
