# Chore 16 — Modal do ambiente centralizado na vertical

**Estado:** a planejar · **Só front** · **Branch:** `chore/16-modal-centralizado` · **Depende de:** [chore 15](15-modal-do-ambiente.md) · **Tela alterada:** sim (modal do ambiente) · Pedido do usuário, 2026-12-17.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como pessoa que usa o app, quero o modal do ambiente no meio da tela também na vertical, para que ele não fique preso ao topo.

## Decisões

- 2026-12-17 (usuário): centralizar o modal verticalmente. Fica para uma sessão posterior à da chore 15.

## Como está hoje

- `components/ui/LargeModal` fica a 40px do topo, com altura máxima de `100dvh - 5.5rem` (48px de folga embaixo). A posição veio do design aprovado na chore 15 e está em `COMPONENTS.md`, "Modal largo".
- Abaixo de 768px o modal é tela cheia: não há o que centralizar.
- A vitrine (`pages/dev/Vitrine`) usa o mesmo componente.

## A ver no planejamento

- A altura do modal muda com o conteúdo (carregando, ver, editar, avisos que aparecem, número de serviços). Centralizado, o topo e o "Fechar" se movem junto a cada mudança: aceitar o salto, ou dar ao modal uma altura fixa?
- Os modais menores (`components/ui/Modal`: Reservar, Bloquear, Liberar e os demais) também são alinhados ao topo, a 96px. Entram nesta história ou ficam como estão?
- Atualizar `COMPONENTS.md` e as telas `App-Ambiente*` em `docs/design/screens/`, que mostram o modal no alto.
