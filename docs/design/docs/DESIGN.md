# .env — Design

App de gerenciamento de ambientes de homologação. Cruza a plataforma de código (deploys, branches, PRs) e o gerenciador de tarefas (tickets, status, pessoas) para mostrar, num board, o estado de cada ambiente: livre, reservado, em uso ou bloqueado.

Referência visual: artifact "`.env — Design final`" (17 telas navegáveis). Este documento diz **como implementar**; o artifact mostra **como deve parecer**. Em caso de dúvida, o artifact vence na aparência e este documento vence no comportamento.

Stack: React + Vite + Tailwind CSS v4. Tokens em `tokens.css` (copiar para `src/index.css`).

## Princípios
1. **Terminal, mas legível.** Estética de terminal (fundo escuro, mono em dados, `>` e `$`), sem sacrificar leitura. Interface em casing normal.
2. **Cor = status.** Verde livre, azul reservado, vermelho em uso, laranja bloqueado. A cor do status aparece no card (borda tinteada), na coluna (borda tracejada e cabeçalho), no valor "Status" e nas seções do modal do ambiente. O botão que muda o status usa a cor do status de destino ("Desbloquear" é a exceção: fica verde). Nunca só cor: sempre texto junto.
3. **Dados em mono, interface em Inter.** Mono só para: nomes de ambiente, tickets, branches, serviços, PRs, status do ticket, ambientes no pipeline, contagens, atalhos, linha de comando, caminho do projeto, logo e o glifo `>` dos botões primários.
4. **Casing.** Texto na caixa original; minúsculo só como estilo em dois lugares: cabeçalhos de coluna (`[livres]`, `[reservados]`, `[em uso]`, `[bloqueados]`) e tokens da linha de status (`2 livre`). Nunca transformar texto digitado por pessoas. Guardar sempre no caso original e aplicar `lowercase` por classe (nunca por `toLowerCase()` nos dados).
5. **Hierarquia por peso, tamanho, cor e espaço.** Nunca só por caixa.
6. **Acessível por padrão.** `<button>`, `<a>`, `<input>` + `<label>` reais; alvo de toque ≥ 44px (48px em botões e campos principais); contraste ≥ 4.5:1; ícones decorativos com `aria-hidden`; ícones sozinhos com `aria-label`; foco visível (`:focus-visible` em acento).

## Layout (decidido)
- **Nav superior** em largura total (altura mín. 64px, borda inferior `line-subtle`, fundo `bg`), presa no topo (`sticky`): some ao rolar para baixo e volta ao rolar para cima (ver SCREENS.md > Casca). Da esquerda: botão de menu lateral, logo `.env_` (cursor piscando), seletor de projeto `~/projetos/[atlas ▾]`, busca (⌘K) à direita, avatar da pessoa (iniciais dela, redondo; o quadrado é da equipe, no menu lateral).
- **Menu lateral** à esquerda, preso na altura da janela na tela larga (o miolo rola por dentro, o "Recolher" sempre à vista), recolhível: expandido 244px (redimensionável pela alça até 360px) (equipe, "Projetos", Atlas › Board / Histórico / Configurações, demais projetos, botão "Recolher") ou recolhido 68px (só ícones, rótulo em `aria-label` e `title`). Botão de alternar na nav (ícone de painel, `aria-expanded`, `aria-label="Alternar menu lateral"`). Persistir a escolha (localStorage). Padrão: expandido; recolhido quando um ambiente está aberto em telas estreitas.
- **Conteúdo** centralizado com `max-w-[1320px] mx-auto`, padding `px-6 pt-5 pb-12`. Em monitor grande aparecem margens laterais (como em páginas de leitura); nav e menu lateral não centralizam.
- **Modal do ambiente** no meio da janela (até 1080px, altura fixa de até 780px; tela cheia abaixo de 768px), com duas colunas a partir de 1024px. **Modais** de ação centralizados (540px), a 96px do topo. Todos com scrim `rgba(5,6,8,.72)`; fecham por X, scrim ou Esc.
- Estrutura da página: `flex-wrap`; conteúdo com `flex: 999 1 560px; min-width: 0` para o menu empilhar em tela estreita. Tabelas largas em caixa com `overflow-x-auto`.
- Efeitos: scanline sutil e linha de acento de 2px no topo (ambos opcionais por preferência; scanline `pointer-events: none`).

## Movimento
No modal do ambiente e nas páginas; os outros modais vêm depois ([spec](../../superpowers/specs/2026-12-17-env-movimento-design.md)). Os valores do modal e da troca de página ficam em `apps/web/src/lib/motion.ts`, sobre a biblioteca `motion`; os da queda, em `apps/web/src/index.css`.

**Modal do ambiente**

| | Caixa | Fundo (scrim) | Duração | Curva |
|---|---|---|---|---|
| Entrada | sobe 24px até o lugar, opacidade 0 → 1 | opacidade 0 → 1 | 250ms | `cubic-bezier(.33,1,.68,1)` |
| Saída | desce 24px, opacidade 1 → 0 | opacidade 1 → 0 | 180ms | `cubic-bezier(.4,0,1,1)` |

**Páginas** (só dentro da casca; nav e menu lateral ficam parados)

| Quando | O que se move | Duração | Curva |
|---|---|---|---|
| Troca de página (dentro do mesmo projeto, ou entre as telas da equipe) | a nova sobe 8px, opacidade 0 → 1; a antiga some na hora | 250ms | `cubic-bezier(.33,1,.68,1)` |
| Primeira abertura (inclui recarregar e entrar) e entrada num projeto (trocar de projeto, ou vir das telas da equipe) | cada peça cai 28px, opacidade 0 → 1, com 45ms entre uma e a seguinte (até 12 passos) | 380ms | `cubic-bezier(.34,1.4,.64,1)` |

- **Peças** (`data-fall`): título, painéis, colunas, cards e linhas. Tela nova marca as suas; esqueleto não cai. Grupo com peças dentro leva `data-fall-group`.
- Depois de a queda terminar, o que aparece não cai.
- Página nova começa no topo; o "Voltar" do navegador devolve a posição. Abrir algo por cima da página não a rola.

Com `prefers-reduced-motion`, não há animação.

## Navegação e rotas sugeridas
```
/login
/onboarding/equipe  →  /onboarding/codigo  →  /onboarding/tarefas  →  /p/atlas
/p/:projeto                       board
/p/:projeto/ambientes/:ambiente   board + modal do ambiente (deep link)
/p/:projeto/historico
/p/:projeto/configuracoes
```
Reservar, Bloquear e Liberar são modais sobre o modal do ambiente ou o board (podem ser sub-rotas `?acao=reservar`). Editar não é uma tela: cada dado se edita no próprio modal do ambiente.

## Bibliotecas recomendadas
- **Radix UI** (ou Base UI) sem estilo + Tailwind: `Dialog` (modais), `Select`, `Switch`, `RadioGroup`, `Checkbox`/toggle, `Tooltip`, `Popover`. É o caminho para o select estilizado (ver COMPONENTS.md).
- `react-router`, `@tanstack/react-query` (sync com as plataformas conectadas), `cmdk` para o ⌘K, `lucide-react` para ícones (mapa em COMPONENTS.md).
- Futuro design system: tokens → componentes primitivos (`Button`, `Field`, `Select`, `Tag`, `Chip`) → compostos (`EnvCard`, `LargeModal`). Manter os primitivos sem regra de negócio.

## Para o Claude Code (CLAUDE.md do projeto)
```md
# .env
Leia antes de mexer em UI: docs/design/DESIGN.md, COMPONENTS.md, SCREENS.md e tokens.css.
- Stack: React + Vite + Tailwind v4. Tokens só via classes/variáveis de tokens.css; nada de hex solto.
- Texto de interface em Inter; dados (ambientes, tickets, branches, serviços, PRs) em font-mono.
- Nome de ambiente sempre pelo componente <EnvName>. Status sempre por data-status.
- Botões/campos ≥ 44px de altura; ícones só com aria-hidden ou aria-label.
- Não aplicar lowercase por JS; só por classe nos dois pontos definidos em DESIGN.md.
```
