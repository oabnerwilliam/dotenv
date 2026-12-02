# 20 — Avisos de falha e sem rede

**Estado:** a fazer · **Depende de:** 11 · **Spec:** §8, §9 · **Origem:** PR #10, homologação da 06 e revisão da 07, decidido na revisão das pendências de 2026-12-01 · **Tela nova: designer primeiro**

Como membro, quero ver quando um envio falhou ou quando estou sem rede.

## Problema
- Fechar um modal de projeto durante o envio e o pedido falhar não avisa nada (`features/projects/*Modal.tsx`).
- Em tela baixa (375×740), a faixa de falha geral de um modal pode ficar fora da área visível (`apps/web/src/features/settings/FormModal.tsx`). Visto de novo na homologação da história 18, em 375×667: a recusa do limite de ambientes nasce abaixo da dobra e o corpo do modal não rola até ela.
- Sem rede, as consultas de projetos, Configurações, conta e membros ficam em pausa sem avisar; só o board avisa (`apps/web/src/lib/` e `features/*/use*.ts`).

## Critérios de aceite
- [ ] Falha de um envio cujo modal já foi fechado é avisada fora do modal.
- [ ] Em 375×740, o aviso de falha dentro de um modal fica visível.
- [ ] Sem rede, projetos, Configurações, conta e membros avisam, como o board.
- [ ] Os modais criados nas histórias 09 e 10 seguem as mesmas regras.

## Plano de implementação
A escrever pelo `planejador`, depois do desenho.
