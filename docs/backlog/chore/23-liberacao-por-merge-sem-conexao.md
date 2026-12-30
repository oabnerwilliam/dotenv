# Fix 23 — Liberação por merge: bloquear sem conexão de código e explicar melhor

**Estado:** a planejar · **Branch:** `fix/f2-liberacao-por-merge-sem-conexao` · **Depende de:** nada · **Spec:** [fase 2](../../superpowers/specs/2026-12-01-env-fase2-design.md), §8 (liberação automática) · **Tela:** alterada (Regras, "Liberação automática") · Pedido do usuário, 2026-12-26.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como admin, quero entender o que a liberação por merge faz e não conseguir ligá-la sem de onde ler os PRs, para não contar com uma regra que nunca vai agir.

## Direção

Do usuário, em 2026-12-26:

- Desativar "Liberar quando o PR/MR for mesclado" sem conexão de código, como a liberação por status é bloqueada sem conexão de tarefas.
- Explicar melhor como ela funciona: o texto atual é **extremamente confuso**.

## Como está hoje

- Em `features/settings/components/ReleaseSection.tsx` (a condição `locked` está em `hooks/useReleaseSection.ts`), só o interruptor de status tem `locked` e motivo à vista; o de merge liga mesmo sem conexão de código.
- Texto atual: "Libera quando o pull request (ou merge request) de todos os serviços que estão fora da branch base foi mesclado na base, depois de o ambiente ficar em uso. Sem PR ou em caso de dúvida, não libera."

## A ver no planejamento

- Propor o texto novo para o usuário aprovar.
- Proposta ainda não decidida: o mesmo comportamento da de status (se já está ligada, dá para desligar; o motivo à vista).
- A API também deve recusar ligar sem conexão de código?
- A [onboarding 01](../onboarding/01-textos-e-dicas.md) prevê um "?" `liberar-por-merge`: combinar para não haver dois textos dizendo a mesma coisa.
