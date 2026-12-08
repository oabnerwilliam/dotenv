# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

Na revisão de 2026-12-01, as anteriores viraram as histórias 18 a 21.

| Origem | Pendência | Onde |
|---|---|---|
| História 20, 2026-12-08 | O aviso de envio que falhou com o modal já fechado tem texto genérico ("Não foi possível concluir o envio"). Se fizer falta, passar um título por mutação (`meta`). Também: conferir no navegador, em 375×740, que a faixa do modal rola à vista (o jsdom só confere a chamada). | Se uma equipe reclamar do texto, ou na próxima conferência visual dos modais |
| História 11, 2026-12-07 | No histórico, o filtro por ambiente de um slug que existe como ativo e como arquivado mostra só os eventos do ativo (o plano manda assim). Se fizer falta, separar os dois no filtro. | Se uma equipe reclamar de eventos de um ambiente recriado com o mesmo nome |
| História 09, 2026-12-07 | As telas `App-Reservar` e `App-Liberar` ainda têm o board antigo ao fundo; no app o modal abre por cima do drawer do ambiente. Redesenhar o fundo com o drawer (`App-Drawer-Reservado`). | Próxima história que mexer nelas (`App-Bloquear` já foi refeita assim, na 10: serve de modelo) |
| História 09, 2026-12-07 | O teste `safe-fetch.spec.ts` ("timeoutMs" esperado 10000, recebido 9999) falhou uma vez numa rodada completa carregada e passou sozinho: depende de relógio. Torná-lo determinístico (relógio falso). | Próxima história que mexer no `safeFetch` |
| História 08 da fase 2, 2026-12-06 | O adaptador do Jira foi escrito pela documentação da API v3 e testado só com respostas falsas: conferir ao vivo (`/myself`, `/search/jql`, `/issue`, `/project/{chave}/statuses`) num site Jira Cloud com projeto fictício e token do usuário. | Antes de a importação ou o sync dependerem do Jira; precisa de site e token do usuário |
| História 08 da fase 2, 2026-12-06 | Jira Data Center (token pessoal em Bearer, busca `/search` em vez de `/search/jql`) não é atendido; o token do Jira Cloud é guardado como `email:token`. Se uma equipe precisar, separar o e-mail num campo próprio da conexão e tratar o Data Center. | Quando uma equipe usar Data Center |
| História 08 da fase 2, 2026-12-06 | Tokens de API do Jira Cloud com escopo (que passam por `api.atlassian.com`, não pelo site) não funcionam com o endereço base do site. | Se uma equipe usar token com escopo |
| História 07 da fase 2, 2026-12-06 | Webhooks do GitHub (deploys) e do gerenciador de tarefas: hoje só há consulta periódica, então um deploy leva até o intervalo (`CODE_SYNC_INTERVAL_SECONDS`) para aparecer. Rota sem sessão, verificação da assinatura da plataforma (spec §11), tradução para observações pelo adaptador (`traduzir webhooks`, spec §5.1) e a mesma chave de deduplicação da leitura. Exige endereço público da API, por isso depende da publicação. A consulta continua como rede de segurança. | Histórias da infra em VPS ([spec](../superpowers/specs/2026-12-01-infra-vps-design.md)) ou logo depois; antes, se as regras e o sync pedirem tempo quase real |
| História 07 da fase 2 (revisão), 2026-12-06 | O tempo limite de 90 s da leitura não cancela a chamada em andamento: o adaptador continua falando com a plataforma depois de a reserva ser liberada, e uma instância que reassuma o serviço pode ler junto. A gravação já é protegida (reserva conferida, `skipDuplicates`). Passar um `AbortSignal` até o `safeFetch`. | Próxima história que mexer no `safeFetch` ou no adaptador de código |
| História 07 da fase 2 (revisão), 2026-12-06 | Entre conferir "o aviso já contou?" e gravar a leitura, um aviso que chegue na janela curta deixa aviso e leitura duplicados (a leitura seguinte não corrige: a chave dela já existe). Refazer a conferência dentro da transação, ou limpar gêmeos também depois do insert. | História de sync, que passa a aplicar as observações |
| História 07 da fase 2 (revisão), 2026-12-06 | A reserva do serviço usa o relógio de cada instância da API; com relógios muito diferentes, a exclusão mútua enfraquece. Usar a hora do banco (`now()`) na reserva. | Antes de rodar mais de uma instância (histórias da infra em VPS) |
| História 07 da fase 2 (revisão), 2026-12-06 | Um 401 ou 403 numa única consulta de status derruba a leitura inteira do serviço (como `no_access`), descartando o que já tinha sido lido; e um deploy criado há mais de uma hora que só termina com sucesso depois fica fora da janela. | Se aparecer na prática |
| História 07 da fase 2, 2026-12-06 | Numa rajada de mais de 30 deploys entre duas leituras (ou nos 7 dias da primeira), os mais antigos da rajada não são lidos: a leitura pega os 30 mais novos e o ponto de leitura avança. Se isso aparecer na prática, paginar a leitura por rodada. | Adaptador de código, quando uma equipe reclamar de deploys faltando |
| História 07 da fase 2, 2026-12-06 | Ambientes efêmeros (um por pull request) geram muitos deploys "sem correspondência" e dividem as 500 observações do projeto com os avisos do pipeline. Considerar guardar só deploys de ambientes cadastrados, ou um teto por fonte. | Histórias de regras e sync (que decidem o que aplicar) |
| História 07 da fase 2, 2026-12-06 | Deploy cujo `ref` é um commit (e não uma branch) é descartado. Resolver a branch pelo commit exige outra consulta por deploy. | História de sync, se fizer falta |
| História 07 da fase 2, 2026-12-06 | Um deploy que passa de uma hora em andamento antes de dar certo escapa da sobreposição da leitura. Aumentar a sobreposição ou guardar o menor deploy ainda pendente. | Se aparecer deploy longo faltando |
| História 07 da fase 2, 2026-12-06 | Depois de `rate_limited` a leitura tenta de novo só no próximo intervalo (sem recuo progressivo). Respeitar o cabeçalho de espera da plataforma. | Ao escalar, ou com muitos serviços por conexão |
| História 06 da fase 2, 2026-12-06 | Avisar quando o token da conexão de código tem permissão de escrita (spec §11). O GitHub só informa os escopos dos tokens clássicos (`x-oauth-scopes`); os de escopo fino não dizem. | Próxima história que mexer no adaptador de código (não coube na 07: a leitura de deploys só usa o token, não o avalia) |
| História 06 da fase 2, 2026-12-06 | O seletor "Escolher da conexão" lista até 500 repositórios sem busca; o cache da lista é por instância da API (mais de uma instância repete a chamada, no máximo a cada minuto). | Se uma equipe passar de ~100 repositórios, ou ao escalar a API |
| História 06 da fase 2, 2026-12-06 | Deduplicar chamadas simultâneas à lista de repositórios e guardar a falha por alguns segundos (um token inválido hoje bate na plataforma a cada abertura do painel). | Ao escalar (a leitura de deploys da 07 não usa essa lista) |
| História 05 da fase 2, 2026-12-06 (atualizada no chore 03, 2026-12-07) | Sem `PUBLIC_API_URL`, o endereço dos trechos vem do cabeçalho `Host` (errado atrás de proxy). Agora também: a base que o trecho do GitHub mostra (e o `Host` que a gera) vem do mesmo cálculo; a API não usa `trust proxy`, então atrás de um proxy que termina o TLS o endereço sai `http://`, e a action `notify-deploy` do GitHub **recusa** `http://` fora de localhost (o passo do pipeline falha, mesmo com `fail-on-error: false`). Tornar a variável obrigatória em produção, com `https`, e documentá-la no README de publicação; avaliar `trust proxy` / `X-Forwarded-Proto` e um aviso no painel quando o endereço gerado for `http://` fora de localhost; `PUBLIC_API_URL` aceita `?` e `#`, que a action recusa (validar na variável). | Histórias da infra em VPS ([spec](../superpowers/specs/2026-12-01-infra-vps-design.md)) |
| História 05 da fase 2, 2026-12-06 | Um token de ingestão vazado, com 500 chamadas, apaga o histórico legítimo de avisos do projeto (a poda mantém só os 500 mais recentes). Considerar limite de requisições por token e retenção por tempo. | História que aplicar os avisos ao ambiente (regras e sync) |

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
