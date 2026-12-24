# Modal do ambiente no lugar do drawer — design

**Data:** 2026-12-17 · **Estado:** aprovado pelo usuário em 2026-12-17 · **Só front** (sem mudança na API, no contrato ou no banco)

A ideia veio de uma referência feita no claude.ai, sem o contexto do app (um `.md` e um HTML, apagados depois que as telas foram aprovadas). A aparência vale pelas telas [`App-Ambiente*.html`](../../design/screens/App-Ambiente.html); o que "a referência" tinha de diferente está dito abaixo.

## O que e por quê

O painel de um ambiente deixa de ser um drawer à direita (560px) e passa a ser um modal largo no centro, em duas colunas, no estilo de um item do Jira: à esquerda o que se faz e o que está ligado ao ambiente; à direita quem está nele e desde quando.

**Objetivos**
- Mesmas informações, ações e regras de hoje, numa composição mais larga.
- O código do drawer sai (não convivem dois painéis).

**Fora do escopo**
- Indicador e botão de sincronização (história [13 da fase 2](../../backlog/fase-2/13-sync-na-interface.md)).
- Menu no status, linha de PR, histórico no modal, fila de espera.
- Qualquer mudança nos cards, no board ou nos modais de Reservar, Liberar e Bloquear.

**Seria um fracasso se:** alguma informação, ação ou estado do drawer sumisse; o foco se perdesse; ou a tela em 375px rolasse na horizontal.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| **A.** Componente novo de modal do ambiente, reaproveitando as seções e a lógica atuais; drawer removido | Mexe em mais arquivos e testes; entrega o layout em duas colunas | **Escolhido** |
| **B.** Só recentralizar o `Drawer` | Rápido, mas continua uma coluna estreita com rodapé: não é o que foi pedido | Descartado |
| **C.** Alargar o `Modal` genérico | Mistura esta tela com os formulários curtos que usam o `Modal` | Descartado |

## Decisões do usuário (2026-12-17)

1. **Editar** acontece dentro do mesmo modal, como hoje (não abre outro por cima).
2. **Pessoas e datas vão para a coluna lateral** ("Detalhes"), como no design.
3. O status na lateral **só mostra**; não é botão nem menu.
4. **Sem sincronização** no topo nesta entrega.

**Mudança (história 30 da fase 2, 2026-12-23):** o botão "Editar" e o formulário saíram. Os dados são editados no próprio modal, campo a campo ([ADR 0016](../../adr/0016-edicao-campo-a-campo.md)), e o status passou a ser o botão que troca o uso. As decisões 1 e 3, e o que este documento diz de editar, ficam como registro do que valia antes.

## Layout

```
┌ atlas › Board › lyra                                [copiar link] [✕] ┐
├──────────────────────────────────────────┬─────────────────────────────┤
│ $ lyra  [Interno]                        │ ● Em uso                    │
│ [> Liberar] [> Editar] [🔒 Bloquear]     │                             │
│ (faixa de falha ao atualizar)            │ Detalhes                    │
│ (avisos: bloqueio, divergência, ticket)  │  Dev     Pedro L.  [Manual] │
│                                          │  QA      Marina T. [Manual] │
│ Ligado a ─────────────────────           │  Desde   22/11, 14:20       │
│  Ticket / Status do ticket / Branch      │  Último deploy  há 40 min   │
│ Serviços ──────────── ✓ 4/4 alinhados    │                             │
│  tabela                                  │ Nota sobre campos manuais   │
└──────────────────────────────────────────┴─────────────────────────────┘
```

### Moldura
- `max-width` 1080px (token novo `--container-modal-lg`; sai `--container-drawer`), fundo `surface`, borda `line-strong`, `rounded-lg`, sombra dos modais; a 40px do topo com 48px embaixo; scrim `.72`; `z-20` (os modais de ação seguem em `z-30`).
- O topo fica fixo e **o corpo rola por dentro** (como o `Modal` de hoje, e não a página), numa só rolagem para as duas colunas, focável pelo teclado ("Detalhes do ambiente").
- Duas colunas a partir de 1024px de janela (principal flexível; lateral 340–400px, fundo `surface-2`, borda esquerda). Abaixo disso, uma coluna.
- Abaixo de 768px ocupa a tela toda, sem cantos nem margens. Ordem em uma coluna: nome, **status**, ações, avisos, "Ligado a", "Serviços", "Detalhes". O status sobe para não depender só da cor no alto da tela.

### Topo
- Caminho `atlas › Board › <ambiente>` (slug do projeto em mono, nome por `EnvName inline`). É texto, sem links.
- **Copiar link** (novo): copia o endereço do ambiente, sem `?acao` nem `?destaque`. Confirma com "Link copiado" numa linha `role="status"`; se o navegador recusar, "Não foi possível copiar o link.".
- **Fechar** (o nome passa de "Fechar painel" a "Fechar"). Recebe o foco ao abrir.
- O nome do diálogo para o leitor de tela continua "Ambiente :nome".

### Coluna principal
- `EnvName lg` e `Tag` do tipo.
- **Ações logo abaixo do nome**, e não mais num rodapé. As regras não mudam:

| Status | Ações |
|---|---|
| livre | Reservar, Editar, Bloquear |
| reservado, em uso | Liberar (só quem pode), Editar, Bloquear |
| bloqueado | Desbloquear, Editar |

  A referência omite "Editar" no livre e "Liberar" no em uso; vale a tabela acima. Como as ações passam a rolar com o conteúdo, num projeto com muitos serviços é preciso voltar ao topo para usá-las.
- Faixa de falha ao atualizar e avisos de bloqueio, divergência e ticket, com os textos e o desenho de hoje (sem `role="alert"`).
- **Ligado a**, com a origem ao lado de cada dado, como hoje: "Ticket", "Status do ticket", "Branch"; "Nota da reserva" e "Motivo" quando houver.
- **Serviços:** a tabela de hoje (origem, deploy detectado e "Restaurar", sem serviços, validação desligada). Com duas colunas, a situação ganha texto visível ("Alinhado", "Diverge") ao lado do ícone; estreita, segue só o ícone com texto para leitor de tela. A tabela **não rola na horizontal** (a referência rolaria).

### Coluna lateral
- **Status:** selo com ponto, cor e nome. Não é clicável.
- **Detalhes** (caixa fixa, sem recolher). Linhas nesta ordem:

| Linha | Quando | Conteúdo |
|---|---|---|
| Dev | sempre | avatar, nome e origem; vazio "—". O detectado e "Restaurar" ficam abaixo |
| QA | sempre | idem |
| Reservado por | há reserva | avatar, nome, "Manual" |
| Expira | há reserva | data e hora, ou "até liberar"; "Manual" |
| Bloqueado por | há bloqueio | avatar, nome, "Manual" |
| Previsão | há bloqueio | data e hora, ou "—"; "Manual" |
| Desde | sempre | início do status (data e hora) |
| Último deploy | sempre | tempo relativo, com data e hora no `title`; vazio "—" |

  "Desde" e "Último deploy" são calculados e não levam origem. Bloqueado com reserva por baixo mostra os dois pares.
- Nota: "Campos editados à mão ficam marcados como Manual e os deploys não os sobrescrevem." (o texto da referência fala em "sync", que não existe na tela).

### Editando
O formulário ocupa a coluna principal (abaixo do nome) com os campos, faixas e textos de hoje. A lateral mostra só o status, "editando informações" e a nota "O que você alterar fica marcado como Manual" (que sai do alto do formulário): assim o modal não muda de tamanho e não exibe Dev e QA antigos ao lado dos campos. "Salvar alterações" e "Cancelar" ficam num **rodapé fixo**, que só existe neste modo (na tela larga os botões não esticam; no celular, um por linha).

## Comportamento (sem mudança)
Rota e `?acao=`; abertura pelo card; X, Esc, scrim e voltar do navegador; foco de volta ao card (ou ao `h1`); "Descartar alterações?"; conflito e recarregar; `?acao=` que não vale mais; ambiente não encontrado; Reservar, Liberar e Bloquear por cima. Não há esqueleto dentro do modal: ele só abre com o board carregado, como o drawer.

## Código e documentos
- `features/environment/EnvironmentDrawer.tsx` → `EnvModal.tsx` (o nome `EnvironmentModal` já é do cadastro nas Configurações); `DrawerSection` → `EnvSection`; `PeopleSection` vira o painel "Detalhes".
- `components/ui/Drawer.tsx` → `components/ui/LargeModal.tsx` (moldura sem regra de negócio). `Vitrine` acompanha.
- Testes do drawer migram; e2e que citam "Fechar painel" ou o painel são ajustados.
- `COMPONENTS.md`, `SCREENS.md`, `DESIGN.md`, `tokens.css` e `index.css` trocam drawer por modal.
- Telas novas `App-Ambiente-*.html` (livre, reservado, em uso, bloqueado, divergência, editar; desktop e 375px), **aprovadas antes do código**. As `App-Drawer-*.html` ficam como referência de textos e estados, como se fez na navegação.
- A referência do claude.ai sai do repositório.
- Backlog: nova história `chore/15-modal-do-ambiente`, feita antes da fila; as histórias 21, 25 e 13 da fase 2 passam a dizer "modal".

## Fica com quem implementa
Medidas finas e classes, divisão em arquivos dentro de `features/environment/`, e como reordenar o status em uma coluna sem embaralhar a ordem de leitura.
