# 20 — Avisos de falha e sem rede

**Estado:** concluída · **Depende de:** 11 · **Spec:** §8, §9 · **Origem:** PR #10, homologação da 06 e revisão da 07, decidido na revisão das pendências de 2026-12-01 · **Sem tela nova:** reaproveita `Banner` e os tokens

Como membro, quero ver quando um envio falhou ou quando estou sem rede.

## Problema
- Fechar um modal de projeto durante o envio e o pedido falhar não avisa nada (`features/projects/*Modal.tsx`).
- Em tela baixa (375×740), a faixa de falha geral de um modal pode ficar fora da área visível (`apps/web/src/features/settings/FormModal.tsx`). Visto de novo na homologação da história 18, em 375×667: a recusa do limite de ambientes nasce abaixo da dobra e o corpo do modal não rola até ela.
- Sem rede, as consultas de projetos, Configurações, conta e membros ficam em pausa sem avisar; só o board avisa (`apps/web/src/lib/` e `features/*/use*.ts`).

## Critérios de aceite
- [x] Falha de um envio cujo modal já foi fechado é avisada fora do modal.
- [x] Em 375×740, o aviso de falha dentro de um modal fica visível.
- [x] Sem rede, projetos, Configurações, conta e membros avisam, como o board.
- [x] Os modais criados nas histórias 09 e 10 seguem as mesmas regras.

## Plano de implementação
Feito na sessão principal, em três partes, todas no front (`apps/web`):

1. **Sem rede** — `lib/queryClient.ts`: `networkMode: 'always'` e `refetchOnReconnect: true` como padrão de **todas** as consultas. Antes só o board e o histórico tinham; as demais ficavam em pausa, sem dado nem erro. Agora falham (depois das tentativas) e mostram a faixa "Não foi possível carregar/atualizar…" que cada tela já tinha. Teste: `MembersPage` sem rede.
2. **Falha de envio depois de o modal fechar** — o `MutationCache` conta quantas telas acompanham cada envio (eventos `observerAdded`/`observerRemoved`). Se o envio falha sem ninguém acompanhando (modal fechado, página trocada), `lib/useSubmitFailure.ts` guarda o aviso e `app/layout/SubmitFailureNotice.tsx` o mostra no alto da casca, com "Fechar". Vale para todos os modais, inclusive os das histórias 09 e 10, sem mexer em cada um. Perda de acesso (`NOT_INVITED`) não gera aviso: a tela já muda.
3. **Faixa de falha dentro do modal à vista** — `components/ui/ModalFailure.tsx` (`Banner` + `scrollIntoView({ block: 'nearest' })` ao aparecer), usado em `ConfirmModal`, `FormModal`, nos três modais de projeto e nas importações.

Limite conhecido: o `scrollIntoView` não é testável no jsdom (só a chamada é conferida); a conferência em 375×740 é visual.
