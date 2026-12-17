# Chore 17 — Mesmo movimento nos outros modais

**Estado:** a planejar · **Só front** · **Branch:** `chore/17-movimento-nos-modais` · **Depende de:** [chore 16](16-modal-centralizado.md) · **Tela alterada:** sim (modais de ação e de formulário) · Pedido do usuário, 2026-12-17.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como pessoa que usa o app, quero que os outros modais entrem e saiam como o modal do ambiente, para o app se mover de um jeito só.

## Decisões

- 2026-12-17 (usuário): os outros modais ganham o movimento depois do modal do ambiente. [Spec](../../superpowers/specs/2026-12-17-env-movimento-design.md), etapa 2.

## Como está hoje

- `components/ui/Modal` (Reservar, Bloquear, Liberar, Desbloquear e os formulários das Configurações), `ConfirmModal` e `DiscardDialog` abrem e fecham na hora.
- `Modal` fica a 96px do topo, com altura do conteúdo.
- A base está em `apps/web/src/lib/motion.ts` (`panelMotion`, `scrimMotion`); o `LargeModal` é o exemplo, inclusive movimento reduzido e o que fazer durante a saída.

## A ver no planejamento

- Os menores também vão para o meio da tela? Se forem, altura fixa não serve: são curtos.
- A saída só anima se o modal continuar montado: cada lugar que faz `{aberto && <Modal />}` precisa de um `AnimatePresence`. Vale um componente comum para isso?
- Modal por cima do modal do ambiente: os dois scrims animando juntos.
- Menus, selects e avisos entram ou ficam de fora?
