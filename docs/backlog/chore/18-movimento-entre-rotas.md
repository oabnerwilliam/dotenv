# Chore 18 — Movimento na troca de rotas

**Estado:** a planejar · **Só front** · **Branch:** `chore/18-movimento-entre-rotas` · **Depende de:** [chore 16](16-modal-centralizado.md) · **Tela alterada:** sim (todas as páginas) · Pedido do usuário, 2026-12-17.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como pessoa que usa o app, quero uma transição suave ao trocar de página, para a navegação parecer contínua.

## Decisões

- 2026-12-17 (usuário): adicionar `motion` à navegação entre rotas, depois do modal do ambiente. [Spec](../../superpowers/specs/2026-12-17-env-movimento-design.md), etapa 3.
- Proposta da spec, a confirmar: o conteúdo da página anima; a nav e o menu lateral ficam parados.

## A ver no planejamento

- Que transição: só fade, ou fade com deslocamento? Em qual sentido?
- A página antiga sai antes de a nova entrar, ou as duas se cruzam? Sair antes atrasa a navegação.
- Telas carregadas sob demanda (`router.tsx`): o que aparece enquanto o arquivo chega.
- Foco e rolagem na troca (`useRescueFocus`, a nav que some e volta).
- Abrir um ambiente (`/ambientes/:slug`) troca a rota, mas não pode animar o board.
- Onde fica o `LazyMotion`: hoje dentro do `LargeModal`; com rotas, na raiz do app.
