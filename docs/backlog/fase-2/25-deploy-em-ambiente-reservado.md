# 25 — Deploy em ambiente reservado vira aviso

**Estado:** a planejar · **Branch:** `feat/f2-25-deploy-em-ambiente-reservado` · **Depende de:** 21 (ação "Usar" no reservado), chore 07 (concluída) · **Spec:** fase 1, §7 ("Expiração"); fase 2, §5 (status automático: deploy em reservado) · **Tela:** alterada (card do board e modal do ambiente) · **Decidido em 2026-12-11**

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como pessoa da equipe, quero que um deploy num ambiente reservado não mude o ambiente por conta própria, mas me avise, para eu dizer se foi engano ou se o ambiente já está em uso, sem digitar tudo de novo.

## O problema

Hoje, um deploy num ambiente reservado atualiza branches e datas (certo), não muda o status (certo), mas **preenche o ticket pela branch** e a consulta ao gerenciador traz título, status e Dev, sem ninguém confirmar. E, quando a reserva vence, o ambiente volta a **livre** e perde ticket, Dev e QA, mesmo com a branch rodando.

## Decisões (usuário, 2026-12-11)

1. **A reserva continua blindando o status.** Deploy num ambiente reservado não o passa a "em uso".
2. **Aviso no ambiente.** Com deploy feito depois do início da reserva, o card do board e o modal do ambiente mostram um aviso com ícone e cor de aviso e texto (status nunca só por cor), por exemplo: "Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?".
3. **Ações do aviso:** "Está em uso" (a ação "Usar" da [21](21-botao-usar.md): encerra a reserva e marca "em uso", mantendo ticket, Dev e QA) e "Foi engano" (dispensa o aviso; um deploy novo o traz de volta). Quem pode: o mesmo da 21.
4. **O ticket pela branch para enquanto o ambiente está reservado.** O deploy só muda branches e datas. A consulta ao gerenciador de um ticket que quem reservou informou continua (não vem do deploy).
5. **Vencimento com aviso sem resposta:** o ambiente fica **"em uso"**, com ticket, Dev e QA mantidos, em vez de livre. Sem deploy, ou com o aviso dispensado e sem deploy novo, o vencimento segue como hoje.
6. "Liberar" à mão continua igual (livre, limpa tudo).
7. **Ticket na passagem de reservado para "em uso"** (pelo aviso, pelo "Usar" ou pelo vencimento): o ticket é preenchido pelas branches atuais, se o ambiente ainda não tem um (mesma regra `ticketParaPreencher`).
8. **Dev na passagem de reservado para "em uso": a regra "em uso exige Dev" (21) é afrouxada neste caso** (usuário, 2026-12-11). Com o ticket preenchido (ou já presente) e o Dev vazio, o responsável é **buscado na hora** no gerenciador e vira o Dev (origem tarefas, como na história 20). Se mesmo assim não vier Dev (ticket sem responsável, gerenciador fora do ar, branch sem ticket, sem conexão de tarefas), o ambiente **passa para "em uso" sem Dev**, e a consulta periódica preenche depois, se puder. Vale para o "Está em uso", para o "Usar" da 21 num ambiente reservado e para o vencimento.
9. **O aviso só aparece quando o status exibido é reservado.** Bloqueado com reserva por baixo não mostra o aviso.

## A ver no planejamento

- **Depois da 21 (concluída):** o "Usar" existe (`EnvironmentsService.use()`, `POST …/use`) e **exige Dev também no reservado**. A exceção da decisão 8 muda `use()` (buscar o responsável na hora; passar sem Dev) e a mensagem `USE_NEEDS_DEV`. O botão e o evento `used` (`kind`: `free` ou `reservation`) já estão prontos; o aviso "Está em uso" chama a mesma rota.

- **Detecção sem campo novo:** o aviso aparece quando algum serviço tem detectado com `deployedAt` posterior a `max(início da reserva, dispensa do aviso)`. Só a dispensa precisa ser guardada (coluna na reserva).
- **Busca do responsável na hora:** fora da transação (como `ticketToSave` faz no Reservar, para não segurar a trava do projeto), com prazo curto; falha ou demora não impede a passagem. No **vencimento**, que acontece ao ler o ambiente, provavelmente não buscar na hora (deixaria a leitura lenta): passar sem Dev e zerar `ticketsTriedAt` para a consulta trazer o Dev logo. Confirmar.
- **Desbloquear** um ambiente com reserva e deploy durante ela: o aviso aparece nessa hora (o status exibido volta a reservado).
- Ajustar a spec: fase 1 §7 ("Expiração") e fase 2 §5 ("reservado ou bloqueado: o deploy só atualiza branches e datas", que já estava desatualizada pela história 19). A história 19 ("preenche em qualquer estado") passa a ter a exceção do reservado.
- Design: aviso no card e no modal do ambiente (desktop e 375px), com os tokens de aviso existentes.

## Testes previstos

- Deploy em reservado: branches e datas mudam, ticket não é preenchido, status continua reservado, aviso aparece.
- "Foi engano": aviso some; deploy novo o traz de volta.
- "Está em uso": reserva encerrada, "em uso", ticket, Dev e QA mantidos, evento no Histórico.
- Vencimento com aviso pendente: "em uso" com tudo mantido; sem deploy ou com aviso dispensado: livre como hoje.
- Deploy anterior ao início da reserva (leitura atrasada): sem aviso.
