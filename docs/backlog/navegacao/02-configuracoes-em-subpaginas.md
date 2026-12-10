# Navegação 02 — Configurações em subpáginas

**Estado:** a planejar (direcionamento; o plano completo é escrito quando chegar a vez) · **Branch:** `feat/nav-02-configuracoes-em-subpaginas` · **Depende de:** nav 01, nav 05, chore 11 · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §1 · **Tela:** alterada (Configurações, menu lateral)

Como membro, quero que cada painel das Configurações seja uma página própria, aberta por um grupo expansível no menu lateral, para chegar direto ao que preciso sem rolar uma página enorme.

## Escopo

- Rotas filhas de `/p/:projeto/configuracoes`: `projeto`, `ambientes`, `servicos`, `regras`, `aviso-do-pipeline`, `leituras`. `/configuracoes` redireciona (replace) para `/projeto`.
- `SettingsPage` vira o layout das subpáginas; cada uma com `PageHeader` e um `h1` (resolver `h1` × `h2` repetido do painel no desenho da tela).
- Menu lateral: "Configurações" vira grupo expansível (`aria-expanded`), aberto sozinho dentro de Configurações; menu recolhido abre painel flutuante (Radix); tela estreita abre em linha.
- Links que citam Configurações apontam para o subitem certo (vazio do board, "Nenhum serviço cadastrado", dica do `ServiceModal`).
- Tira "Configurações" do dropdown do avatar (fica redundante).
- **ADR `0008`** (Configurações em subpáginas) e atualização de `SCREENS.md`, `COMPONENTS.md` e das telas `App-Config*`.

## Toca em

`router.tsx`, `SideNav.tsx`, `TeamMenu.tsx`, `SettingsPage.tsx`, `BoardStates.tsx`, `EditForm.tsx`, `ServicesTable.tsx`, `ServiceModal.tsx`; testes `SideNav`, `TeamMenu`, `BoardPage`, `ProjectScope` e os dos painéis; e2e `settings`, `projects`, `connections`, `import`, `pipeline-notice`, `deploy-apply`, `ticket-from-deploy`.

## Ao planejar

- Rever o plano da história 24 e da chore 11 contra esta (caminho e nome do painel).
- Partir do menu da nav 05: as seções do projeto já são itens principais (sem recuo), e o grupo Configurações e os subitens seguem esse desenho.
- Decidir se é chore ou história numerada.
- Cada subpágina com o estado "carregando" e "erro" que o painel já tem; conferir foco ao trocar de subpágina.
