# Navegação 04 — Avatar e menu do usuário

**Estado:** a planejar (direcionamento) · **Branch:** `feat/f2-nav04-menu-do-usuario` · **Depende de:** nav 02 (Configurações já saiu do dropdown) e nav 03 (Membros e Conexões já têm entrada no rodapé) · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §4 · **Tela:** alterada (nav do topo)

Como pessoa usando o app, quero que o avatar da nav seja **meu**, e que o menu dele mostre quem eu sou e de qual equipe, para não confundir usuário com equipe.

## Escopo

- O avatar mostra as **iniciais da pessoa** (`sigla(user.name)`), **redondo** (o da equipe, no menu lateral, é retangular). Nome acessível: o nome da pessoa.
- Dropdown: avatar, **nome e e-mail**, a linha "Equipe <nome>" (informação, não link), as contas salvas, "Adicionar conta", "Sair" e "Sair de todas". Sem mudança de comportamento na troca de conta (`AccountMenuItems`).
- Sai do dropdown: Membros e Conexões (já no rodapé) e Configurações (já saiu na 02).
- `TeamMenu` vira `UserMenu` (arquivo, testes, termos em `lib/termos.ts` se houver).
- Atualiza `SCREENS.md` ("Menu da equipe" → "Menu do usuário"), `DESIGN.md` (avatar da nav), `COMPONENTS.md` e as telas `App-Menu-Equipe*` (renomear para `App-Menu-Usuario*` ou anotar o novo nome).
- Registra a tela de configurações do usuário como pendência (já registrada em `pendencias.md`).

## Toca em

`TeamMenu.tsx` (→ `UserMenu.tsx`), `TopNav.tsx`, `termos.ts`; testes `TeamMenu` (403 linhas), `AppShell`, `accessAndSignOut`, `reloadDuringSignOut`, `AccountNotice`; e2e `accounts`, `auth`, `members`, `projects`.

## Ao planejar

- O fluxo de saída e troca de conta tem muitos testes: renomear sem mudar comportamento, num commit só de renomeação antes de mexer no conteúdo.
- Nome de usuário vazio ou só e-mail (conta sem nome): iniciais a partir do e-mail.
