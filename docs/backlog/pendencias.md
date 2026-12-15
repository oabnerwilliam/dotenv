# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

Na revisão de 2026-12-01, as anteriores viraram as histórias 18 a 21.

| Origem | Pendência | Onde |
|---|---|---|
| História 05 da fase 3, 2026-12-14 | Avisar o próprio .env a cada deploy, com a action `notify-deploy` no workflow Deploy: serve de prova de ponta a ponta do aviso, agora que há endereço público. Pede um projeto e um token de ingestão no app em produção. | Depois das seis histórias da infra, ou junto dos webhooks |
| Chore 13 (revisão), 2026-12-11 | O commit do aviso do pipeline aceita hexadecimal em maiúsculas (`packages/shared/src/pipeline-notice.ts`), mas a plataforma devolve o sha em minúsculas e o casamento do aviso com a leitura (`startsWith` em `isTold` e `removeCodeTwins`, e `sameCommit` no `shared`) diferencia maiúsculas. Um aviso com o commit em maiúsculas não é gêmeo da leitura e conta dois deploys. Já existia antes da chore 13. Se aparecer: normalizar o commit do aviso para minúsculas na validação. | Próxima história que mexer na validação do aviso ou no `sameCommit`, ou se uma equipe mandar o commit em maiúsculas |
| Nav 04 (revisão), 2026-12-14 | As iniciais de uma pessoa usam a `sigla` das equipes, que pega a primeira letra da última palavra: um nome do Google com sufixo ("Alex Souza (Acme)") vira "A(". Se aparecer: ignorar palavras que não começam por letra ou número (vale também para as siglas de equipe e projeto). | Próxima história que mexer na `sigla`, ou se alguém reclamar das iniciais |
| Pedido do usuário, 2026-12-10 | **Tela de configurações do usuário.** As configurações do app hoje são do projeto; o avatar da nav passa a ser do usuário (nav 04), e uma tela só dele (preferências de quem usa, não do projeto nem da equipe) ainda não existe nem tem conteúdo definido. | História própria depois da nav 04, quando houver o que pôr nela |
| Pedido do usuário, 2026-12-09 | **QA inferido pelo ticket.** O design diz "assignee da subtask de homologação" (`SCREENS.md`), mas o adaptador do Jira não lê subtasks e o nome e o tipo da subtask mudam de projeto para projeto (exigiria configuração). A história 20 trata só o Dev. | História própria depois da 20, quando uma equipe pedir ou decidir como achar a subtask |
| História 20, 2026-12-08 | O aviso de envio que falhou com o modal já fechado tem texto genérico ("Não foi possível concluir o envio"). Se fizer falta, passar um título por mutação (`meta`). Também: conferir no navegador, em 375×740, que a faixa do modal rola à vista (o jsdom só confere a chamada). | Se uma equipe reclamar do texto, ou na próxima conferência visual dos modais |
| História 11, 2026-12-07 | No histórico, o filtro por ambiente de um slug que existe como ativo e como arquivado mostra só os eventos do ativo (o plano manda assim). Se fizer falta, separar os dois no filtro. | Se uma equipe reclamar de eventos de um ambiente recriado com o mesmo nome |
| História 09, 2026-12-07 | A tela `App-Liberar` ainda tem o board antigo ao fundo; no app o modal abre por cima do drawer do ambiente. Redesenhar o fundo com o drawer (`App-Drawer-Reservado`). (`App-Reservar` foi refeita na 11 da fase 2.) | Próxima história que mexer nela (`App-Bloquear` e `App-Reservar` servem de modelo) |
| História 08 da fase 2, 2026-12-06 | Jira Data Center (token pessoal em Bearer, busca `/search` em vez de `/search/jql`) não é atendido; o token do Jira Cloud é guardado como `email:token`. Se uma equipe precisar, separar o e-mail num campo próprio da conexão e tratar o Data Center. | Quando uma equipe usar Data Center |
| História 08 da fase 2, 2026-12-06 | Tokens de API do Jira Cloud com escopo (que passam por `api.atlassian.com`, não pelo site) não funcionam com o endereço base do site. | Se uma equipe usar token com escopo |
| História 07 da fase 2, 2026-12-06 | Webhooks do GitHub (deploys) e do gerenciador de tarefas: hoje só há consulta periódica, então um deploy leva até o intervalo (`CODE_SYNC_INTERVAL_SECONDS`) para aparecer. Rota sem sessão, verificação da assinatura da plataforma (spec §11), tradução para observações pelo adaptador (`traduzir webhooks`, spec §5.1) e a mesma chave de deduplicação da leitura. Exige endereço público da API, por isso depende da publicação. A consulta continua como rede de segurança. | Histórias da infra em VPS ([spec](../superpowers/specs/2026-12-01-infra-vps-design.md)) ou logo depois; antes, se as regras e o sync pedirem tempo quase real |
| História 07 da fase 2 (revisão), 2026-12-06 | Um 401 ou 403 numa única consulta de status derruba a leitura inteira do serviço (como `no_access`), descartando o que já tinha sido lido; e um deploy criado há mais de uma hora que só termina com sucesso depois fica fora da janela. | Se aparecer na prática |
| História 07 da fase 2, 2026-12-06 | Numa rajada de mais de 30 deploys entre duas leituras (ou nos 7 dias da primeira), os mais antigos da rajada não são lidos: a leitura pega os 30 mais novos e o ponto de leitura avança. Se isso aparecer na prática, paginar a leitura por rodada. | Adaptador de código, quando uma equipe reclamar de deploys faltando |
| História 10 da fase 2 (revisão), 2026-12-08 | A primeira leitura de um serviço (7 dias, até 30 deploys) aplica os deploys em ordem e grava um evento "Editado" para cada estado intermediário. Considerar aplicar só o mais novo de cada ambiente e serviço numa rodada. | História 13 (sync na interface), ou se uma equipe reclamar do Histórico cheio |
| História 12 da fase 2 (revisão), 2026-12-10 | A liberação pelo status chama `listStatuses` a cada rodada de cada projeto com a regra ligada, mesmo sem ticket mudando de status (chamar só se algum ambiente foi para um status escolhido). Também: ambiente reservado ou bloqueado cujo ticket já foi para um status liberador nunca é liberado depois (a regra só dispara na mudança); e ambiente com todos os serviços na base (ex.: a `main` reimplantada depois do merge) fica "em uso" sem liberação automática. Dizer isso na tela ou tratar. | História 13 (sync na interface), ou se uma equipe reclamar |
| História 12 da fase 2, 2026-12-10 | Liberação pelo PR mesclado: uma consulta por serviço e branch a cada rodada (sem paginação nem webhook), só o PR mais recente da branch conta, e o cache não existe entre rodadas. Com muitos ambientes em uso por projeto, a plataforma pode limitar as chamadas; a falha vira dúvida (não libera) e não aparece na tela. Considerar mostrar "última conferência" e o motivo no painel Regras, e usar webhook de PR. | História 13 (sync na interface), ou se uma equipe reclamar de liberação que não veio |
| História 11 da fase 2 (revisão), 2026-12-09 | Ticket escolhido na busca e salvo com a plataforma fora do ar fica com origem "tarefas" e o título e o status que o navegador mandou (vindos da busca, mas não conferidos). A consulta periódica corrige na próxima rodada; considerar mostrar "não conferido" até lá. | História 13 (sync na interface) |
| História 19 da fase 2 (revisão), 2026-12-09 | O deploy que preenche um ticket ligado ao gerenciador zera `tickets_tried_at` para a consulta rodar logo; se uma consulta do mesmo projeto já estiver em andamento, ela grava `tickets_tried_at = agora` ao terminar e o título e o status do ticket novo esperam o intervalo inteiro (até 5 min) em vez de ~30 s. Só atrasa. Gravar a tentativa só se ela não foi zerada no meio. | História 13 (sync na interface), ou se alguém reclamar da demora |
| História 06 da fase 3 (conferência da action), 2026-12-15 | O guia de operação já diz que o 409 `CONFLICT` do aviso do pipeline pede nova tentativa, mas **a action `notify-deploy` (repositório `dotenv-actions`) não tenta de novo no 409**: o `curl --retry 3` só repete timeout, 429 e 5xx, e o passo falha (com `fail-on-error` ligado, derruba o job de quem usa). Falta: repetir o 409 na action (um laço curto no `notify.sh`), e dizer o mesmo no README dela e no trecho do pipeline que o app mostra (texto em `apps/api`/`apps/web`). | Próxima mexida na action ou no trecho do pipeline, ou quando um job reclamar de 409 |
| História 07 da fase 2, 2026-12-06 | Deploy cujo `ref` é um commit (e não uma branch) é descartado. Resolver a branch pelo commit exige outra consulta por deploy. | História de sync, se fizer falta |
| História 07 da fase 2, 2026-12-06 | Um deploy que passa de uma hora em andamento antes de dar certo escapa da sobreposição da leitura. Aumentar a sobreposição ou guardar o menor deploy ainda pendente. | Se aparecer deploy longo faltando |
| História 07 da fase 2, 2026-12-06 | Depois de `rate_limited` a leitura tenta de novo só no próximo intervalo (sem recuo progressivo). Respeitar o cabeçalho de espera da plataforma. | Ao escalar, ou com muitos serviços por conexão |
| História 06 da fase 2, 2026-12-06 | Avisar quando o token da conexão de código tem permissão de escrita (spec §11). O GitHub só informa os escopos dos tokens clássicos (`x-oauth-scopes`); os de escopo fino não dizem. | Próxima história que mexer no adaptador de código (não coube na 07: a leitura de deploys só usa o token, não o avalia) |
| História 06 da fase 2, 2026-12-06 | O seletor "Escolher da conexão" lista até 500 repositórios sem busca; o cache da lista é por instância da API (mais de uma instância repete a chamada, no máximo a cada minuto). | Se uma equipe passar de ~100 repositórios, ou ao escalar a API |
| História 06 da fase 2, 2026-12-06 | Deduplicar chamadas simultâneas à lista de repositórios e guardar a falha por alguns segundos (um token inválido hoje bate na plataforma a cada abertura do painel). | Ao escalar (a leitura de deploys da 07 não usa essa lista) |
| Fase 3, história 02, 2026-12-12 | O front carrega o `supabase-js` inteiro (227 kB; 60 kB comprimido) e usa só o Auth. Trocar por `@supabase/auth-js` mexe no login e nas contas salvas. | Se o primeiro carregamento incomodar |
| Antiga 12 da fase 1, adiada no planejamento da fase 3 história 04, 2026-12-13 | **Acessibilidade.** Conferir retorno de foco no Safari, leitor de tela e zoom de 200%; e os casos em que o foco se perde: cai no `body`, `useRescueFocus` leva ao título depois de clique em área vazia, "Tentar de novo" bem-sucedido na falha da conta, falha ao arquivar leva ao diálogo, área rolável sem foco com nomes longos em tela pequena e "Tentar de novo" sem retorno visível sem rede (PRs #3, #5, #9, #10, #11 e história 13). | História própria depois da fase 3, ou se alguém usar o app com teclado ou leitor de tela e reclamar |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| Decisão do usuário, 2026-12-04 | Dar regras aos tipos de ambiente (interno, externo, base), hoje só rótulos. Candidata natural: avisar quando um ambiente **base** tem serviço fora da branch principal (a fase 2 já sabe a branch base de cada serviço). Só vira história quando o usuário decidir quais regras quer. | Spec da fase 1, §6 ("Tipo do ambiente") |

## Descartadas das revisões antigas (PRs #3 a #11)

Para consulta; reabrir se incomodar.

| Origem | Sugestão | Motivo |
|---|---|---|
| #5 | `EnvName` poucos pixels mais alto que nas telas | cosmético |
| #5 | Corpo do modal pequeno em tela muito baixa; duplo clique abre e fecha a camada | caso raro |
| #5 | CSS de produção com classes usadas só na vitrine | sem efeito para quem usa |
| #9 | Novas tentativas atrasam a faixa de erro em alguns segundos | comportamento intencional |
| #10 | Corrida ao arquivar leva a "não encontrado"; lista até 30 s desatualizada entre abas | caso raro, se corrige sozinho |
| #10 | "Voltar" do navegador muda a página por trás de "Novo projeto" | caso raro |
| #10 | Menu continua aberto depois de navegar em tela estreita | decisão D3 da história 05 |
| #11 | Enter duas vezes no botão principal fecha o modal | caso raro |
| #11 | Pessoa removida vê o board em cache até a próxima chamada | a API recusa as ações; o board da 07 atualiza a cada 30 s |
