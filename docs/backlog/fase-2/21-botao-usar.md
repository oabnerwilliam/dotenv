# 21 — Botão "Usar" no modal do ambiente

**Estado:** a planejar · **Branch:** `feat/f2-21-botao-usar` · **Depende de:** 09 e 10 da fase 1; **depois da 20** · **Spec:** fase 1, §7 · **Tela:** alterada (ações do modal do ambiente)

Direcionamento. O plano é escrito quando chegar a vez da história. Decidido em 2026-12-09 (era a 20).

Como pessoa da equipe, quero marcar um ambiente como "em uso" direto do modal do ambiente, inclusive o que eu reservei, para não passar por Liberar e perder ticket, Dev e QA.

## Direção

- Botão "Usar" nas ações do modal do ambiente para ambiente **livre** ou **reservado**.
- **Livre:** passa a "em uso" (atalho do que Editar já faz).
- **Reservado:** encerra a reserva e marca "em uso" numa só ação, mantendo ticket, Dev e QA, com evento no Histórico; só quem reservou ou um admin.
- Hoje não há caminho de reservado para em uso: editar o uso não muda o status exibido (a reserva vence) e Liberar zera o uso.
- **Regra nova (2026-12-09): não vai para "em uso" sem Dev**, por Editar e pelo "Usar". Ticket e QA continuam opcionais; a reserva não muda. A regra vai em `packages/shared`.

## Quem pode usar no reservado (usuário, 2026-12-11)

- **Quem reservou, o Dev e o QA** do ambiente (quem é as duas coisas conta uma vez só). Admin: confirmar no planejamento (hoje admin libera reserva de outra pessoa).
- Reconhecer o Dev e o QA exige saber que o membro logado é aquela pessoa, e hoje Dev e QA são texto livre. Depende da **identidade do membro nas plataformas** (`pendencias.md`). Se esta história vier antes, entra só "quem reservou" (e admin, se confirmado), e o Dev e o QA ficam anotados na pendência da identidade; se a identidade vier antes, entram aqui.
- O botão "Está em uso" do aviso de deploy em ambiente reservado ([25](25-deploy-em-ambiente-reservado.md)) é esta mesma ação.
- **Ticket pela branch na passagem:** ao passar de reservado para "em uso", o ticket é preenchido pelas branches atuais, se o ambiente ainda não tem um (`ticketParaPreencher`). Vale também para a 25.
- **Exceção à regra "em uso exige Dev" na passagem de reservado para "em uso"** (2026-12-11): com o Dev vazio, o responsável do ticket é buscado na hora no gerenciador; se não vier, passa sem Dev. Detalhes na [25](25-deploy-em-ambiente-reservado.md), decisão 8.

## A ver no planejamento

Mensagem de erro quando falta o Dev (no campo, em Editar; no próprio modal, no "Usar"); o que o botão faz com ambiente bloqueado (provavelmente nada); estados do botão (enviando, falha).

## Vindo da história 12 (2026-12-10)

- O **status automático** (deploy de branch fora da base marca ambiente livre como "em uso", [chore 12](../chore/12-deploy-na-base-nao-marca-em-uso.md)) não olha o Dev: hoje marca "em uso" sem Dev. Com a regra nova, decidir o que o deploy faz com ambiente sem Dev (marcar mesmo assim, ou só avisar) e ajustar `deployMarcaEmUso` em `packages/shared/src/auto-rules.ts`. A história 20 já preenche o Dev pelo ticket, o que ajuda quando há ticket.
