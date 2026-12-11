# 0008 — Configurações em subpáginas

**Estado:** aceita (2026-12-10) · **História:** navegação, 02 · **Spec:** [navegação](../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md), §1

## Contexto

As Configurações do projeto eram uma página só (`/p/:projeto/configuracoes`) com seis painéis empilhados: Projeto, Ambientes, Serviços, Regras, Aviso do pipeline e Leitura do código. A página já era comprida, e as histórias seguintes (paginação dos deploys, leituras das conexões) a alongariam ainda mais. Não havia como abrir um painel direto por endereço, e o link do board vazio caía no topo da página, longe do painel Ambientes.

A spec da fase 1 descrevia Configurações como uma página com painéis; mudar isso é decisão do usuário (aprovada em 2026-12-10).

## Decisão

Cada painel vira uma **rota filha** de `/p/:projeto/configuracoes`: `projeto`, `ambientes`, `servicos`, `regras`, `aviso-do-pipeline` e `leituras`. Uma lista única (`SETTINGS_PAGES`) alimenta as rotas, o menu e os links.

- `/configuracoes` e qualquer subcaminho desconhecido redirecionam com `replace` para `/configuracoes/projeto`: favoritos e links antigos continuam funcionando, sem entrada a mais no histórico.
- O `h1` de cada subpágina é o nome do painel, com o caminho em mono acima; o card do painel perde o `h2` e é nomeado pelo `h1`.
- No menu lateral, "Configurações" vira um grupo expansível (aberto sozinho dentro de Configurações). No menu recolhido, o ícone abre um painel flutuante (`DropdownMenu` do Radix) com os subitens.
- Foco: no menu aberto, fica no subitem escolhido (como Board e Histórico); no recolhido, o painel fecha e o foco vai ao `h1` da subpágina.

## Alternativas descartadas

- **Uma página com âncoras** (os subitens rolam até o card): mudança menor, mas a página continua comprida e o painel não tem endereço próprio.
- **Abas dentro da página**, sem mexer no menu: o menu lateral não ganha subitens, e as abas competiriam com as abas internas do painel de leituras (história 24).

## Consequências

- Parâmetros de URL de um painel ficam só na subpágina dele (`?avisos=` da chore 11, `?leitura=` da história 24).
- Os links que citavam "as Configurações" passam a levar ao subitem certo, exceto onde tirariam a pessoa de uma edição sem salvar (formulário do ambiente, modal de serviço): ali fica só o texto "Configurações > Serviços" ou "Configurações > Projeto".
- "Configurações" sai do menu do avatar, que fica redundante com o grupo.
- Trocar de painel passou a ser trocar de página: um formulário com alteração não salva (Regras) pergunta "Descartar alterações?" antes de sair (`useBlocker` do React Router; decisão do usuário, 2026-12-10). Recarregar ou fechar a aba não pergunta.
- As telas `App-Config-*` de estados continuam valendo para o conteúdo dos painéis; a casca delas é a da página única antiga.
