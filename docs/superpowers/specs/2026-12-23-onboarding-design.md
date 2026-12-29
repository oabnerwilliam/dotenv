# Onboarding e explicações nas telas

**Data:** 2026-12-23 · **Estado:** aprovada em 2026-12-23 · **Trilha:** iniciativa `docs/backlog/onboarding/`, branches `feat/onb-NN-slug`, PRs `feat(onb): …`

**Atualização (2026-12-29, [chore 22](../../backlog/chore/22-pagina-deploys.md)):** a página "Aviso do pipeline" passou a se chamar **Deploys** (`/configuracoes/deploys`), em três cards. Onde este documento cita o nome ou o endereço antigo da página, vale o novo.

## Por quê

Quem chega ao app não sabe o que fazer nem em que ordem. Não sabe quando conectar as plataformas, que tipo de token criar, com quais permissões, o que são projetos, serviços e ambientes, nem o que as regras fazem e quanto importam.

## Objetivos

- Um admin de equipe nova chega a um board com ambientes, com as conexões funcionando, sem ajuda de fora.
- Quem entra como membro entende o board e as ações na primeira entrada.
- Cada tela de configuração explica o que é aquilo, para que serve e o que vem antes.
- Criar o token de cada plataforma vira um passo a passo na própria tela.

## Não objetivos

- Central de ajuda ou documentação fora do app.
- Passo de convidar a equipe.
- Mudar o que as regras, a leitura de deploys ou as conexões fazem (fora o teste automático ao salvar a conexão).
- OAuth ou instalação de app nas plataformas: continua sendo token.

## Anti-objetivos (se acontecer, falhou)

- O guia bloquear a tela ou obrigar a seguir: sempre dá para sair.
- O guia reaparecer para quem disse "Não mostrar mais".
- Equipes que já usam o app serem interrompidas quando isto for publicado.
- Um passo aparecer como feito sem funcionar (token errado salvo, por exemplo).
- Explicação essencial que só existe ao passar o mouse.

## Abordagens consideradas

| | Como é | A favor | Contra |
|---|---|---|---|
| A. Só reactour | Tour que escurece a tela e passa de página em página | Muito guiado; biblioteca conhecida | O fundo escuro atrapalha formulários e a saída para criar o token; provável conflito com os modais (não testado) |
| **B. Lista + reactour (escolhida)** | Painel de primeiros passos que não bloqueia; reactour aponta onde clicar e faz o tour do membro | Aguenta pausa, recarregamento e formulários | Duas peças para manter |
| C. Só a lista | Painel próprio, sem biblioteca | Mais simples | Nada aponta na tela; o tour do membro vira uma janela de texto |

Escolha do usuário em 2026-12-23: **B**.

## Restrições

- **Neutralidade:** `packages/shared/src/__tests__/neutralidade.test.ts` proíbe nomes de plataforma em `apps/web`, `packages/shared`, `e2e` e `docs/design`. O que é específico de plataforma (passo a passo, permissões, links, campos da credencial) vem do registro de provedores em `apps/api/src/adapters/`, por `ProviderInfo`. O resto do texto diz "plataforma de código" e "gerenciador de tarefas".
- Regras de interface do projeto: só tokens, alvos ≥ 44px, teclado completo, foco visível, 375px, pt-BR. Os estilos padrão do reactour são substituídos por tokens.
- A CSP do front não aceita estilo sem nonce. Conferir o reactour no build de produção.
- Telas novas ou alteradas passam por `docs/design/screens/` e pela aprovação do usuário antes do código.

## Ordem de entrega

1. **Textos e dicas** (`01`): vale sozinha e resolve a dúvida dos tokens.
2. **Guia do admin e tour do membro** (`02`): reaproveita os textos da 01.

## 01 · Textos e dicas

**Dois níveis.** O essencial (ordem, pré-requisito, token, permissões) fica escrito na tela. O conceito (o que é um projeto, um serviço, um ambiente, cada regra) fica num "?" que abre ao clicar ou pelo teclado. Usar o Popover do Radix, que já está instalado.

| Onde | O que falta explicar |
|---|---|
| Início sem projeto | As conexões vêm antes; o que é um projeto |
| Conexões | Para que serve cada tipo; depois de criar, escolher a conexão no projeto |
| Modal de conexão | Passo a passo da plataforma escolhida (abaixo) |
| Configurações > Projeto | O que as conexões do projeto ligam; sem elas nada é lido |
| Serviços | O que é; repositório e branch base; importar |
| Ambientes | O que é; o nome como o pipeline chama; importar pede serviços com repositório |
| Regras | O que cada uma faz, o que vem ligado e a consequência de ligar |
| Aviso do pipeline e Leituras | Os dois caminhos pelos quais um deploy chega ao board |
| Board | O que significa cada status; vazio e sem serviços, apontar primeiro para Serviços |

**Modal de conexão.**

- Por plataforma de código (GitHub): criar um token *fine-grained*, escolher a organização como dona, dar leitura em Metadata, Deployments, Pull requests e Actions. Link que abre a criação já preenchida (`https://github.com/settings/personal-access-tokens/new?name=dotenv&metadata=read&deployments=read&pull_requests=read&actions=read`). Avisar que a organização pode exigir aprovação de um admin, e que o token expira.
- Por gerenciador de tarefas (Jira Cloud): usar **"Create API token"**, e **não** "with scopes" (o app não atende tokens com escopo). Link `https://id.atlassian.com/manage-profile/security/api-tokens`. O token tem as permissões da conta e vence em até um ano. Endereço no formato `https://suaempresa.atlassian.net`.
- **E-mail e token em dois campos**, juntados como `email:token` antes de enviar. O registro diz quais campos a credencial tem; o front não conhece a marca.
- Salvar a conexão **já testa** o token (ao criar e ao trocar o token) e mostra o resultado. Se o teste falhar, a conexão continua salva, com o motivo à vista.

**A confirmar antes de escrever o texto:** as permissões acima vêm da documentação oficial (conferida em 2026-12-23), não de um token real. A história começa criando um token com só essas quatro e rodando teste, importação, leitura de deploys e leitura de PR. A leitura de ambientes aparece na tabela do GitHub sob "Actions", não sob "Environments".

**Ordem na fila:** a história 29 da fase 2 reorganiza a página Regras, então a 01 vem depois dela. A 26, se vier depois, escreve o texto da própria seção.

## 02 · Guia do admin

Um painel "Primeiros passos" com o progresso. No desktop fica num canto; em 375px vira uma barra recolhida embaixo. Não bloqueia a tela, pode ser minimizado e não cobre modais.

| # | Passo | Está feito quando |
|---|---|---|
| 1 | Conectar a plataforma de código | há conexão de código testada com sucesso |
| 2 | Conectar o gerenciador de tarefas (pode pular) | há conexão de tarefas testada com sucesso |
| 3 | Criar o projeto | há um projeto ativo |
| 4 | Escolher as conexões no projeto | o projeto do guia tem a conexão de código (e a de tarefas, se o passo 2 foi feito) |
| 5 | Cadastrar os serviços | o projeto tem um serviço |
| 6 | Cadastrar os ambientes | o projeto tem um ambiente ativo |
| 7 | Conferir as regras | o admin clica em "Entendi" |
| 8 | Saber como os deploys chegam | o admin clica em "Entendi" |

- **Passo atual:** explica em uma ou duas frases, com "Me leve lá" (navega) e "Mostrar onde" (o reactour destaca o botão).
- **Progresso** calculado dos dados reais. Passo feito fora de ordem conta. Concluído o guia, apagar algo depois não o faz voltar.
- **Projeto do guia:** o projeto ativo mais antigo da equipe.
- **Quem não usa uma plataforma de código atendida** não completa o passo 1: os outros contam do mesmo jeito, e a pessoa sai por "Não mostrar mais".
- **Vários admins:** o progresso dos passos 1 a 6 é da equipe; pular, "Entendi" e dispensar são de cada pessoa.
- **Sair:** "Não mostrar mais", em qualquer passo. Volta pelo item "Primeiros passos" do menu do usuário.
- **Guardado no servidor**, por vínculo (pessoa na equipe), e não no navegador.
- Só admins veem.

## 02 · Tour do membro

- Reactour, na primeira vez que a pessoa vê um board com ao menos um ambiente.
- Poucos passos: as colunas e o que cada status significa; abrir um ambiente; reservar, usar, liberar e bloquear; onde fica o histórico.
- Dá para sair a qualquer momento (botão e Esc), e não volta sozinho. Há "Tour do board" no menu do usuário.
- Admin que, no primeiro acesso, encontra a equipe já com ambiente vê este tour, e não o guia.

## Publicação para quem já usa

A migração marca o tour como visto para os vínculos existentes, e o guia como dispensado nas equipes que já têm ambiente. Admin de equipe ainda sem ambiente vê o guia.

## Decisões

Do usuário (2026-12-23): o guia vai até tudo configurado, com opção de sair; admin e membro têm guias; abordagem B.

Propostas minhas, para conferir na aprovação:

1. "Não mostrar mais" com item no menu para trazer de volta.
2. O gerenciador de tarefas pode ser pulado.
3. O passo 8 (como os deploys chegam): sem ele, o board pode ficar parado depois de "tudo configurado".
4. Salvar a conexão já testa o token.
5. Campos separados de e-mail e token.
6. Quem já usa o app não é interrompido.

## Fica para o planejamento de cada história

- O texto exato de cada tela (entra nos desenhos, para aprovação).
- O formato em `ProviderInfo` para o passo a passo e os campos da credencial.
- Onde guardar o estado (colunas no vínculo ou tabela própria) e o contrato que entrega o progresso.
- Como marcar os elementos que o reactour destaca, e a versão do `@reactour/tour` (a 3.8.0 aceita React 19).
- Registrar a trilha `onboarding/` (nome de branch e de PR) no `CLAUDE.md` e no `docs/backlog/README.md`.
