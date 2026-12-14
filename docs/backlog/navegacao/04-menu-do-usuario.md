# Navegação 04 — Avatar e menu do usuário

**Estado:** concluída (2026-12-14, sessão autônoma; [PR #119](https://github.com/oabnerwilliam/dotenv/pull/119)) · **Branch:** `feat/nav-04-menu-do-usuario` · **Depende de:** nav 02 (Configurações já saiu do dropdown) e nav 03 (Membros e Conexões já têm entrada no rodapé) · **Spec:** [navegação](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §4 · **Tela:** alterada (nav do topo)

Como pessoa usando o app, quero que o avatar da nav seja **meu**, e que o menu dele mostre quem eu sou e de qual equipe, para não confundir usuário com equipe.

## Escopo

- O avatar mostra as **iniciais da pessoa** (`sigla`), **redondo** (o da equipe, no menu lateral, é retangular). Nome acessível: o nome da pessoa.
- Dropdown: avatar, **nome e e-mail**, a linha "Equipe <nome>" (informação, não link), as contas salvas, "Adicionar conta", "Sair" e "Sair de todas". Sem mudança de comportamento na troca de conta (`AccountMenuItems`).
- Sai do dropdown: Membros e Conexões (já no rodapé) e Configurações (já saiu na 02).
- `TeamMenu` vira `UserMenu`.
- Atualiza `SCREENS.md`, `DESIGN.md`, `COMPONENTS.md` e as telas `App-Menu-Equipe*`.
- A tela de configurações do usuário já está em `pendencias.md`.

## Como está hoje

- `app/layout/TeamMenu.tsx`: gatilho 44px `rounded-md` sobre `accent` com `sigla(team.name)`, nome acessível "Equipe Acme"; painel `aria-label="Equipe"` com cabeçalho (sigla, nome, slug), "Membros", "Conexões" e `AccountMenuItems`.
- `AccountMenuItems`: com uma conta (ou sem a lista), mostra um bloco estático de **nome e e-mail**; com várias, a lista. Só o `TeamMenu` usa o componente.
- `TERMO_EQUIPE_TITULO` (`lib/termos.ts`) continua valendo na linha "Equipe <nome>": nada a mudar ali.
- A API nunca manda nome vazio: sem nome no provedor, `user.name` é **"Sem nome"** (`token-verifier.ts` e `members.service.ts`). A lista de contas salvas, nesse caso, usa o e-mail.

## Decisões do plano

- **Conta sem nome** (nome vazio, igual ao e-mail ou "Sem nome"): o menu usa o e-mail como nome (iniciais, nome do botão e uma linha só no cabeçalho), como a lista de contas já faz. O texto "Sem nome" vira a constante `NO_NAME` em `packages/shared`, usada pela API e pelo front (sem mudar o que a API devolve).
- **Sem repetição:** o bloco estático de nome e e-mail do `AccountMenuItems` sai, porque o cabeçalho passa a mostrar os dois. Com várias contas, a conta em uso continua marcada na lista.
- **Nome do menu:** o do botão (o nome da pessoa), que é o padrão do Radix. O e-mail e a linha da equipe são a **descrição** do menu, para o leitor de tela (texto estático não é alcançado pelas setas); no limite de contas, a dica entra na mesma descrição.
- **Pendência do `useShellBar`** (nav 05, revisão): **descartada**. Ignorar o foco que vem de um portal também ignoraria o foco nos itens deste menu: aberto pelo teclado com a página rolada, a nav sumiria com o menu na tela. O caso apontado (modal "Novo projeto") continua inofensivo.
- **Telas de design:** renomear as seis do menu da fase 1 para `App-Menu-Usuario*` e atualizar o avatar nelas e nas `App-Casca-*`. As demais telas ficam com o avatar antigo, com ressalva no `SCREENS.md` (mesmo critério das navegações 03 e 05). `App-Menu-Equipe` (troca de equipe, fase de integrações) fica como está.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD (CLAUDE.md, "Como implementar"). Passos com `- [ ]`.

**Meta:** o avatar e o menu da nav são da pessoa.

**Arquitetura:** o `TeamMenu` é renomeado para `UserMenu` sem mudar nada e depois tem o gatilho e o cabeçalho trocados. O `AccountMenuItems` perde o bloco estático (e a prop `user`).

**Tecnologias:** React 19, React Router 7, Radix (`radix-ui`), Tailwind v4, Vitest + Testing Library, Playwright.

### Restrições globais

- Gatilho: 44×44 `rounded-full` sobre `accent` (texto `bg`, 14/700), iniciais `sigla(nome)` com `uppercase` e `aria-hidden`; nome acessível em `sr-only`.
- Cabeçalho: avatar 40px redondo (`aria-hidden`), nome 15/600, e-mail 12,5px `fg-muted`, "Equipe <nome>" 12,5px `fg-muted`. Inter, caixa original, `wrap-anywhere`, sem link.
- Depois do separador: contas (se 2 ou mais), "Adicionar conta", "Sair" e, com várias, separador e "Sair de todas as contas".
- Troca de conta e saída sem mudança de comportamento.
- Sem mudança na API (além da constante) nem no banco. Só tokens; alvos ≥ 44px; pt-BR; testes em `__tests__/`; dados fictícios.

### Foco da revisão

1. **Uma conta só:** nome e e-mail aparecem uma vez, no cabeçalho (tarefa 3).
2. **Lista indisponível** (armazenamento bloqueado): cabeçalho e "Sair" (tarefa 3).
3. **Conta sem nome:** "Sem nome" não vira as iniciais "SN" (tarefa 3).
4. **Nome e e-mail longos, sem espaços:** quebram dentro do painel, a 375px (tarefa 5).
5. **Saindo:** o menu continua aberto, com o mesmo cabeçalho e os itens desativados (testes existentes).

---

### Tarefa 1: Renomear `TeamMenu` para `UserMenu` (sem mudar comportamento)

**Arquivos:** `app/layout/TeamMenu.tsx` → `UserMenu.tsx`; `app/layout/__tests__/TeamMenu.test.tsx` → `UserMenu.test.tsx`; `TopNav.tsx` (import); comentários "menu da equipe" em `AccountMenuItems.tsx` e `menuItem.tsx`.

- [x] **Passo 1:** `git mv` dos dois arquivos e renomear `TeamMenu`/`TeamMenuProps` e os `describe`.
- [x] **Passo 2:** `pnpm --filter @env/web exec vitest run src/app/layout` e `typecheck` verdes.
- [x] **Passo 3:** commit `refactor(web): renomeia TeamMenu para UserMenu`.

### Tarefa 2: Design

**Arquivos:** as seis telas em `docs/design/screens/` (`App-Menu-Equipe-Fase1` → `App-Menu-Usuario`; `-Sem-Projeto`, `-Contas`, `-Contas-Limite`, `-Contas-Longos`, `-Saindo` → `App-Menu-Usuario-*`) com os links entre elas e o `docs/design/index.html`; o avatar das `App-Casca-*`; `DESIGN.md`, `SCREENS.md`, `COMPONENTS.md`; a spec da fase 1 (linha "Menu da equipe") e a da troca de conta; `README.md`.

- [x] **Passo 1:** desenhar as telas, só com tokens existentes; atualizar os documentos.
- [x] **Passo 2:** abrir as telas no navegador (desktop e 375px); `pnpm lint` sem erro.
- [x] **Passo 3:** commit `docs(design): avatar e menu do usuário`.

### Tarefa 3: Avatar e cabeçalho do usuário

**Arquivos:** `packages/shared/src/auth.ts` (`NO_NAME`), `apps/api/src/auth/token-verifier.ts`, `apps/api/src/members/members.service.ts`, `app/layout/UserMenu.tsx`, `app/layout/AccountMenuItems.tsx`.
**Testes:** `app/layout/__tests__/{UserMenu,AppShell,SideNav}.test.tsx`, `app/__tests__/{accounts,reloadDuringSignOut,RequireMember}.test.tsx`, `pages/__tests__/HomePage.test.tsx`.

**Interfaces:**

```ts
export const NO_NAME = 'Sem nome'; // packages/shared
type AccountMenuItemsProps = { accounts: Account[]; limitHintId: string }; // sai `user`
```

- [x] **Passo 1: testes que falham** (`UserMenu.test`):
  - o botão se chama "Alex Souza", com "AS" em `aria-hidden` e `rounded-full`; não há botão "Equipe Acme";
  - o menu se chama "Alex Souza" e é descrito por e-mail e "Equipe Acme"; nome e e-mail aparecem uma vez com uma conta; o slug não aparece;
  - itens: uma conta, `['Adicionar conta', 'Sair']`; várias, mais "Sair de todas as contas"; lista indisponível, `['Sair']`; sem Membros, Conexões ou Configurações, sem links;
  - conta sem nome ("Sem nome", vazio ou igual ao e-mail): botão com o e-mail, iniciais dele ("al") e o e-mail uma vez.
  - Os testes de "Membros" e "Conexões" pelo menu saem (cobertos no `SideNav.test`); os de teclado e de saída passam a partir de "Adicionar conta" como primeiro item.
- [x] **Passo 2:** ver falhar; **Passo 3:** implementar; **Passo 4:** web inteiro verde e os testes de `token-verifier`.
- [x] **Passo 5:** commit `feat(web): o avatar da nav e o menu são da pessoa`.

### Tarefa 4: Ponta a ponta

**Arquivos:** `e2e/{accounts,auth,connections,members,projects}.spec.ts`, `e2e/images/publicado.spec.ts`.

- [x] **Passo 1:** o avatar passa a ser "Dona Acme" (`exact`); Membros e Conexões passam a ser abertos pelo grupo Equipe do menu lateral; a checagem de acessibilidade passa a ser do "menu do usuário".
- [x] **Passo 2:** `pnpm gates e2e/accounts.spec.ts e2e/auth.spec.ts e2e/connections.spec.ts e2e/members.spec.ts e2e/projects.spec.ts e2e/shell.spec.ts` verde.
- [x] **Passo 3:** commit `test(e2e): menu do usuário`.

### Tarefa 5: Conferência, revisão e entrega

- [x] **Passo 1:** usar o app no navegador (Playwright), desktop e 375px, só com teclado: uma e várias contas, conta sem nome, nome e e-mail longos, menu aberto com a página rolada, recarregar com o menu aberto, clique duplo no avatar. Screenshots em `test-results/homologacao/`.
- [x] **Passo 2:** `pnpm gates --all` (mudou `packages/shared` e a casca).
- [x] **Passo 3:** chamar o `revisor` com esta história e o diff; dar destino a cada sugestão.
- [x] **Passo 4:** push e PR `feat(nav): o avatar e o menu do topo passam a ser da pessoa`; atualizar os índices do backlog no próprio PR; CI verde e comentário de pareceres.

## Ao concluir

- **Revisão:** APROVADO, sem bloqueantes nem importantes. Quatro sugestões:
  - documentos que ainda diziam "menu da equipe": corrigido no PR;
  - nome longo de pessoa sem teste no navegador: corrigido no PR (`e2e/projects.spec.ts`);
  - nada protegia o motivo do descarte da pendência do `useShellBar`: corrigido no PR (teste com foco num portal);
  - iniciais de nomes com sufixo ("Alex Souza (Acme)" vira "A("): registrada em [`pendencias.md`](../pendencias.md).
- **CI (1ª rodada):** falhou um teste de ponta a ponta por corrida no próprio auxiliar novo (`openTeamPage` lia o botão do menu antes de o React redesenhar depois de mudar a largura). Corrigido no auxiliar; o app não tinha defeito.
- **Desvio do plano:** nenhum. O log dos portões foi apagado pelo próprio Playwright, que limpa `test-results/` ao começar: guardar logs fora dessa pasta.

## Fora desta história

- Tela de configurações do usuário (só registrada).
- Foto da pessoa no avatar (`avatarUrl`): a história pede iniciais.
- Identidade e "atribuir a mim" (fase 2 · 27).
