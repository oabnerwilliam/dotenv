# Telas, comportamento e regras

Cada tela tem um artboard no artifact "`.env — Design final`" (mesmo nome entre parênteses).

## Modelo de dados (sugestão)
```ts
type Status = 'livre' | 'reservado' | 'uso' | 'bloqueado';
type Origem = 'code' | 'tracker' | 'pipeline' | 'manual';

interface Ambiente {
  id: string; nome: string;               // "Lyra" (caixa original; exibir minúsculo por classe)
  tipo: 'interno' | 'externo' | 'base';
  pipelineEnvironment: string;        // "lyra"
  status: Status;
  desde?: string;                         // início do status atual
  ticket?: { chave: string; titulo: string; status: string };
  branch?: string; pr?: { numero: number; aberto: boolean };
  ultimoDeploy?: string;
  servicos: { nome: 'ui'|'server'|'batch'|'menu'; branch: string; deployEm: string; ok: boolean }[];
  pessoas: { papel: 'Dev'|'QA'; usuario: Usuario; origem: Origem }[];
  reserva?: { por: Usuario; ate?: string; nota?: string };
  bloqueio?: { por: Usuario; motivo: string; descricao: string; previsao?: string; desde: string };
  manual: Partial<Record<'status'|'ticket'|'dev'|'qa', { valor: string; detectado: string }>>; // campos editados à mão
}
interface Evento { quando: string; ambiente: string; tipo: 'deploy'|'reserva'|'liberacao'|'bloqueio'|'status'; texto: string; origem: Origem }
```

## Regras de negócio
- **Origem da informação** (Tag Código / Tarefas / Pipeline / Manual em cada dado): deploys, branches e PRs vêm da plataforma de código (por ambiente no pipeline e repositório); ticket, status do ticket e pessoas vêm do gerenciador de tarefas; reservas, bloqueios e edições são manuais.
- **Ticket ↔ ambiente:** extraído do nome da branch com a regex configurável (padrão `[A-Z]+-\d+`), por serviço. Branches de serviços diferentes com tickets diferentes = divergência.
- **Status "em uso":** o deploy mais recente está numa branch de feature (≠ base: `main`/`master`/release) **e** essa branch ainda existe na plataforma de código **e** o ticket ligado tem status do ticket entre os escolhidos nas Configurações (padrão `in homolog`; pode incluir `ready for qa`). Branch base consistente nos serviços sem reserva = **livre**.
- **Descoberta do QA:** assignee da subtask de homologação do ticket; Dev: assignee do ticket.
- **Equipe/organização:** o nome do conceito ("equipe" na UI por enquanto) ainda não foi decidido; manter o rótulo num único lugar (constante de i18n) para trocar fácil.
- **Serviços alinhados:** os 4 serviços (ui, server, batch, menu) na mesma branch. Senão: `3/4`, aviso laranja no card e no modal apontando o serviço divergente.
- **Reservar:** ticket opcional (busca no gerenciador de tarefas), prazo (4 horas, 24 horas, 3 dias, até liberar; padrão = Configurações, 24 horas), nota opcional. Resultado: status reservado em nome de quem reservou até o prazo. Ao expirar, volta a livre, a não ser que haja um deploy sem resposta (abaixo).
- **Usar:** botão no modal do ambiente livre ou reservado (`App-Ambiente-Livre`, `App-Ambiente-Reservado`), de um clique, sem modal: marca "em uso" e, num reservado, encerra a reserva no mesmo passo, com ticket, Dev e QA mantidos. Só quem reservou ou um admin usa o reservado. Num ambiente livre sem Dev, a ação é recusada e o erro aparece abaixo dos botões, em `role="alert"` (`App-Ambiente-Usar-Sem-Dev`); num reservado sem Dev ela passa, e o responsável do ticket, se o gerenciador responder, vira o Dev. Aparece ao lado de Reservar (livre) e antes de Liberar (reservado); em uso e bloqueado não têm o botão.
- **Deploy em ambiente reservado** (fase 2, história 25; `App-Ambiente-Reservado-Deploy` e o card em `App-Board-Variacoes`): o deploy não muda o status; o card e o modal avisam "Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?", com ícone e cor de aviso. O card só mostra o texto (o clique nele abre o modal). No modal, o aviso é o primeiro depois das ações, com o título "Deploy em ambiente reservado"; quem reservou e os admins veem `> Está em uso` (vermelho, o mesmo "Usar") e `Foi engano` (secundário, sem confirmação; um deploy novo traz o aviso de volta). Respondido, o aviso some e o foco vai ao "Fechar". Falha ao dispensar: "Não foi possível dispensar o aviso: …" em `role="alert"`. Bloqueado com reserva por baixo não avisa. Se a reserva vence sem resposta, o ambiente fica "em uso" com ticket, Dev e QA.
- **Liberar:** encerra a reserva (ou o uso manual) e volta a livre; nota opcional; opção de avisar quem reservou. Só quem reservou (ou admin) libera.
- **Bloquear:** motivo (Migração de banco, Deploy quebrado, Manutenção de infra, Outro), descrição (aparece no card), previsão opcional, avisar quem está usando. Bloqueado ignora o sync para o status (continua mostrando deploys). **Desbloquear** devolve ao status detectado.
- **Edição manual:** Status, Ticket, Dev e QA são editáveis; o valor editado vira "Editado manualmente" com o detectado ao lado e "restaurar"; **o sync não sobrescreve campos manuais** até restaurar.
- **Liberação automática** (configurável, ligada): quando a branch do ambiente é removida/mergeada, o ambiente volta a livre.
- **Sem fila de espera** nesta versão (não implementar; não deixar ganchos visíveis na UI).
- **Sync:** indicador "Código + Tarefas · sincronizado há 1 min" + botão atualizar (44×44, `aria-label="Sincronizar agora"`). Atualização automática em intervalo e ao focar a aba.

## Telas
1. **Board** (`App-Board`): linha `$ env status --project=atlas` + tokens de contagem por status (clicar destaca a coluna e esmaece as outras; clicar de novo limpa) + indicador de sync. Quatro colunas na ordem livres, reservados, em uso, bloqueados. Cards como em COMPONENTS.md.
2. **Modal do ambiente por status** (`App-Drawer` em uso, `-Hydra` divergência, `-Livre`, `-Reservado`, `-Bloqueado`): ações conforme a tabela de COMPONENTS.md > "Modal do ambiente". Sem histórico no modal (fica na página própria). Tag de origem em cada dado.
3. **Editar informações** (desenho antigo; desde a história 30 da fase 2 não há formulário, ver "Editar no modal do ambiente") (`App-Drawer-Editar`): nota "o que você editar fica marcado como manual…", campos Status (select), Ticket (mono), Dev, QA, cada um com a dica do valor detectado e a origem; "restaurar" nos editados. Salvar (`> Salvar alterações`) / Cancelar.
4. **Reservar** (`App-Reservar`), **Bloquear** (`App-Bloquear`), **Liberar** (`App-Liberar`): modais. Select aberto: `App-Select-Aberto`.
5. **Histórico** (`App-Historico`): filtros Ambiente, Tipo, Período (7 dias, Hoje, 30 dias); eventos agrupados por dia, mais recentes primeiro; cada linha com hora, ambiente (inline com ponto de status), texto (verbo em negrito, branches/tickets em mono) e Tag da origem.
6. **Configurações** (`App-Config`, `App-Config-Subpagina`): uma subpágina por painel (**Projeto**, **Ambientes**, **Serviços**, **Regras**, **Deploys**, **Leituras das conexões**), desde a navegação 02. Ver "Configurações do projeto (fase 1)". Status do ticket e liberação automática entram na fase 2 (ver "Painel Regras: liberação automática").
7. **Login** (`App-Login`): só `> Continuar com Google`. Sem e-mail nem senha; abaixo do cartão, os links para as páginas abertas. Ver "Acesso (fase 1)".
8. **Criar equipe** (`App-Onb-Empresa`): nome, endereço (slug em mono) e primeiro projeto, sem stepper. Ver "Acesso (fase 1)". Desde a fase 4 vem depois da **Escolha** (`App-Onb-Escolha`: criar ou entrar em uma equipe), para quem não tem equipe. `App-Onb-Codigo` e `App-Onb-Tarefas` ficam para a fase de integrações.

## Estados, busca e menu da equipe (artboards no grupo "Estados, busca e menu da equipe")
Na fase 1, os estados do board são os de "Board e modal do ambiente (fase 1)": os três primeiros itens abaixo descrevem a fase de integrações.

- **Board vazio** (`App-Board-Vazio`): painel tracejado com `$ env list --project=atlas`, título "Nenhum ambiente ainda", texto, ações `> Importar da plataforma` (principal) e "Criar ambiente"; mostra quantos ambientes foram encontrados.
- **Carregando** (`App-Board-Carregando`): colunas reais com cabeçalho e contagem `–`, cards em esqueleto no formato do card (barras `bg-avatar` com pulso de opacidade; sem animação com `prefers-reduced-motion`). Container `role="status" aria-busy="true"` com texto "Carregando ambientes" para leitor de tela.
- **Erro de sincronização** (`App-Board-Erro`): faixa `role="alert"` laranja acima do board: título, detalhe com código do erro e idade dos dados mostrados, botões "Tentar de novo" (laranja, com ícone) e "Ver conexões". O indicador de sync vira laranja ("Código · falhou · Tarefas · sincronizado há 12 min"). O board continua visível com os últimos dados.
- **Sem permissão** (`App-Sem-Permissao`): ver "Acesso (fase 1)".
- **Busca ⌘K** (`App-Busca`): diálogo de 640px a 96px do topo; campo de 56px; grupos Ambientes, Tickets, Branches, Pessoas; item selecionado em `accent/10` com texto `accent`; rodapé com atalhos (↑↓ navegar, Enter abrir, Esc fechar). **Sem resultado** (`App-Busca-Vazia`): "Nada encontrado para “zzz”" e dica de como buscar.
- **Menu da equipe** (`App-Menu-Equipe`; artboard da fase de integrações, anterior à navegação 04, que passou o avatar e o menu do topo à pessoa: ver "Menu do usuário"): ao clicar no avatar `AC` da nav abre um menu de 320px alinhado à direita (`role="menu"`, `aria-haspopup`, `aria-expanded`): cabeçalho com avatar, nome e `env.app/slug`; Membros (nº de pessoas), Conexões (status do código e das tarefas com ponto verde), Configurações da equipe; "Trocar de equipe" (lista com check na atual) e "Criar nova equipe"; dados do usuário (nome, e-mail) e Sair. Fecha com Esc, clique fora ou ao escolher um item; foco volta ao avatar.

## Landing (fase 3)
A página pública em `/`, para quem não entrou. Desenho: [env-landing-D.html](../screens/env-landing-D.html), com os ajustes em [2026-12-17-env-landing-design.md](../../superpowers/specs/2026-12-17-env-landing-design.md) (que vence o desenho quando divergirem).

| Rota | Situação | Tela |
|---|---|---|
| `/` | sem sessão guardada no navegador | landing |
| `/` | com sessão | como hoje: o projeto (ver "Casca e projetos (fase 1)") |

- Ordem: barra (logo, atalhos das seções, "Começar"), topo com o board de exemplo, "Hoje" (`#hoje`), os quatro estados (`#palco`), três passos (`#como`), recursos (`#recursos`), "E o resto do dia a dia", chamada final (`#comecar`) e rodapé (links de Sobre, Privacidade e Termos).
- "Começar" e "Começar agora" levam a `/login`.
- Tudo o que é exemplo é desenho: sem foco, fora do leitor de tela quando repete um texto, e marcado como "Dados de exemplo.".
- Atalhos das seções só a partir de 768px; o palco vai para cima dos textos até 900px.
- Movimento: ver "Abordagens para o movimento" no desenho. Com movimento reduzido, tudo aparece no estado final.

## Acesso (fase 1)
Todas as telas desta seção usam `AuthLayout` (logo no topo, sem nav, menu lateral ou seletor de projeto). As rotas de projeto e de membros usam a casca: ver "Casca e projetos (fase 1)".

### Rotas e estados
| Rota | Situação | Tela |
|---|---|---|
| `/login` | padrão | `App-Login` |
| `/login` | indo ao Google | `App-Login-Redirecionando` |
| `/login` | falha ao iniciar ou no retorno | `App-Login-Erro` |
| `/sobre` | aberta, com ou sem sessão | `App-Publica-Sobre` |
| `/privacidade` | aberta, com ou sem sessão | `App-Publica-Privacidade` |
| `/termos` | aberta, com ou sem sessão | `App-Publica-Termos` |
| `/auth/callback`, rotas protegidas | trocando o código ou consultando `/me` | `App-Sessao-Carregando` |
| rotas protegidas | `/me` falhou (exceto 401) | `App-Sessao-Erro` |
| `/onboarding` | sem equipe, com a criação liberada | `App-Onb-Escolha` |
| `/onboarding` | sem equipe, sem permissão para criar | `App-Onb-Escolha-Sem-Criar` |
| `/onboarding` | saindo | `App-Onb-Escolha-Saindo` |
| `/onboarding/entrar` | convites e busca com resultado | `App-Onb-Entrar` |
| `/onboarding/entrar` | sem convites, busca ainda vazia | `App-Onb-Entrar-Vazio` |
| `/onboarding/entrar` | busca sem resultado | `App-Onb-Entrar-Busca-Vazia` |
| `/onboarding/entrar` | pedido pendente | `App-Onb-Entrar-Pedido` |
| `/onboarding/entrar` | carregando, falha, limite de buscas | `App-Onb-Entrar-Carregando`, `-Erro`, `-Limite` |
| `/onboarding/equipe` | formulário vazio | `App-Onb-Empresa` |
| `/onboarding/equipe` | erro nos campos | `App-Onb-Empresa-Erro` |
| `/onboarding/equipe` | enviando | `App-Onb-Empresa-Enviando` |
| `/onboarding/equipe` | erro geral | `App-Onb-Empresa-Falha` |
| `/sem-permissao` | e-mail que o Google não confirmou | `App-Sem-Permissao`, `-Saindo` |

`/`, com sessão, leva o membro ao projeto padrão (se não estiver na lista, ao primeiro; sem projeto, mostra "Nenhum projeto ainda"); sem sessão guardada no navegador, mostra a [landing](#landing-fase-3). A tela de status da API fica em `/status`, pública. Nas demais rotas protegidas, sessão ausente ou expirada leva a `/login`.

### Entrar em uma equipe (fase 4, história 01c)
Rota `/onboarding/entrar`, só para `no_team`. Cartão de 640px no `AuthLayout` com `h1` "Entrar em uma equipe", duas seções e o botão "Voltar" (leva a `/onboarding`). Telas `App-Onb-Entrar` e variações.
- **Convites recebidos** (`h2`): "Convites para <e-mail>. Você só entra se aceitar." Uma linha por convite (do mais antigo ao mais novo): nome da equipe (600), endereço em mono e "como Membro/Admin", e "Convidado por <nome> (<e-mail>)", para reconhecer o remetente, já que os nomes de equipe não são únicos. Ações: `Aceitar` (acento) e `Recusar` (secundário), 44px. Aceitar leva ao board da equipe; recusar tira o convite da lista. Sem convites: "Nenhum convite para este e-mail. Peça a um admin para convidá-lo ou procure a equipe abaixo."
- **Procurar uma equipe** (`h2`): campo "Nome da equipe" (`type="search"`), com a dica "Digite pelo menos 3 letras. Só aparecem equipes que escolheram ser encontradas." A busca roda sozinha depois de uma pausa na digitação, só com 3 letras ou mais. Cada resultado (no máximo 10) mostra o nome e o endereço em mono, com `Pedir para entrar`. Sem resultado: "Nenhuma equipe encontrada para “…”. A equipe pode não ter liberado a busca: peça um convite a um admin." (`role="status"`). Limite de buscas (429): faixa laranja "Muitas buscas seguidas".
- **Pedido pendente** (`App-Onb-Entrar-Pedido`): no alto, "Pedido enviado" com o nome e o endereço da equipe, a data e "Um admin precisa aprovar; você não recebe e-mail, então volte aqui depois", e o botão `Cancelar pedido` (laranja). A busca fica escondida até cancelar. Aceitar um convite também cancela o pedido. Quando um admin aprova, a próxima consulta de `/me` leva a pessoa ao board; se recusa, o pedido some e a busca volta.
- **Carregando:** barras de esqueleto com `role="status"` e "Carregando convites". **Falha** ao carregar os convites: faixa laranja com "Tentar de novo"; a busca continua disponível.
- Pedido para equipe que deixou de aparecer na busca, ou pessoa que já entrou em outra: a faixa de erro da ação mostra a mensagem da API ("Equipe não encontrada.", "Esta conta já faz parte de uma equipe.").
- Foco inicial no `h1`. Depois de aceitar, recusar ou cancelar, o foco vai ao título da seção.

### Login
- Um único botão. Ao clicar, fica desativado (só por `aria-disabled="true"`, sem perder o foco; novas ativações são ignoradas), mantém o rótulo e a linha de situação abaixo mostra "Abrindo o Google…". Se a página voltar do cache do navegador (botão Voltar), o botão volta a ficar ativo.
- Falha: `Banner` laranja acima do botão, "Não foi possível entrar" / "O login com o Google não foi concluído. Tente de novo." Texto fixo: nunca repetir o parâmetro `error` da URL.
- Abaixo do cartão: "Ao entrar, você concorda com os Termos de serviço e a Política de privacidade." (os dois nomes são links) e o link "Sobre o dotenv".
- **Páginas abertas** (`/sobre`, `/privacidade`, `/termos`; `App-Publica-*`): `AuthLayout`, um cartão de texto de até 680px com o `h1` e, abaixo, os links entre as três. O texto está em `apps/web/src/pages/public/`, e o contato vem das variáveis de build.

### Escolha: criar ou entrar em uma equipe (fase 4)
Para quem entrou com o e-mail verificado e ainda não tem equipe (estado `no_team`). Cartão de 560px (`AuthLayout`) com `h1` "Você ainda não faz parte de uma equipe", a frase "Crie a sua para começar ou entre em uma que já existe.", uma lista de duas opções, "E-mail em uso" e "Sair".
- **Criar uma equipe** (`h2`): "Você vira admin, cria o primeiro projeto e convida quem trabalha com você." e o botão `> Criar equipe` (acento), que leva a `/onboarding/equipe`. Com `canCreateTeam` falso (chave de abertura desligada ou limite de equipes criadas alcançado; a tela não distingue), a opção continua à vista com `Tag` "Indisponível", o texto "A criação de equipes não está liberada para esta conta." e o botão desativado (`App-Onb-Escolha-Sem-Criar`).
- **Entrar em uma equipe** (`h2`): "Aceite um convite que você recebeu ou ache uma equipe pelo nome e peça para entrar." e o botão "Entrar em equipe" (secundário), que leva a `/onboarding/entrar`. Com convites pendentes, o texto da opção diz quantos ("Você tem 2 convites esperando."); com um pedido pendente, diz para qual equipe ("Seu pedido para Acme espera um admin.").
- Botão desativado: só por `aria-disabled="true"`, sem perder o foco, com `aria-describedby` apontando o texto da opção. Em 375px os botões das opções ocupam a largura toda.
- Saindo: só "Sair" fica desativado, a linha "Saindo…" aparece embaixo e "Criar equipe" também deixa de navegar (`App-Onb-Escolha-Saindo`). O foco inicial é o `h1`.
- Quem tem e-mail não verificado nunca vê esta tela: vai a "Sem permissão" (abaixo).

### Criar equipe
- Começa vazio. O endereço acompanha o nome (slug) até a pessoa editá-lo. O slug do primeiro projeto é derivado do nome e não aparece na tela.
- Erros ficam abaixo do campo, depois da dica; o foco vai ao primeiro campo com erro. Textos: "Informe o nome da equipe.", "Informe o nome do primeiro projeto.", "Informe o endereço." (endereço vazio), "Use letras minúsculas, números e hífens, sem hífen no começo ou no fim." (formato), "Use ao menos 2 letras ou números no nome do projeto." Endereço que já existe (a API devolve 409 no campo): "Este endereço já está em uso.", abaixo de "Endereço", com o foco nele; os valores digitados ficam.
- Enviando: "Criar equipe" e "Voltar" ficam desativados (só por `aria-disabled="true"`, sem perder o foco; novos envios são ignorados); abaixo das ações, "Criando a equipe…".
- Erro geral: `Banner` laranja entre o último campo e as ações, título "Não foi possível criar a equipe" e, no detalhe, a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."; passou do limite de equipes criadas: "Você já criou o máximo de equipes permitido (3)."). Os valores digitados ficam. Em um 409 (a conta já faz parte de uma equipe, ou o endereço está em uso), consultar `/me` de novo: se a pessoa já é membro, segue para a tela do estado retornado; se não, a tela fica como está, com o erro.
- Criada a equipe, a tela passa ao board do primeiro projeto, com o foco no `h1`. "Sair" durante o envio leva a `/login` e a resposta que chegar depois é ignorada.
- Ações, nesta ordem: `> Criar equipe` (Enter envia), "Voltar" (desde a fase 4: leva à "Escolha", em `/onboarding`) e "Sair".

### Sem permissão (e-mail não verificado)
Desde a fase 4 esta tela é só de quem tem e-mail que o Google não confirmou (estado `email_unverified`): quem tem e-mail verificado e não tem equipe vê a "Escolha". Painel tracejado com cadeado, `h1` "O Google não confirmou este e-mail", texto "Sem o e-mail confirmado, não dá para criar nem entrar em uma equipe. Confirme o e-mail na sua conta do Google ou saia para usar outra conta." (serve com ou sem outra conta salva), "E-mail em uso" com o e-mail (quebra a linha se for longo; vazio se o token não trouxe e-mail) e "Sair". Saindo: `App-Sem-Permissao-Saindo`. Nenhuma das opções de equipe aparece, nem nome de equipe ou projeto (quem está de fora não recebe esses dados).

### Sessão
- Carregando: painel em esqueleto com `role="status"`, `aria-busy="true"` e o texto "Carregando sua sessão" para leitor de tela. Sem pulso com `prefers-reduced-motion`.
- Falha: `Banner` laranja "Não foi possível carregar sua conta" / "Confira sua conexão e tente de novo." (com 429: "Muitas requisições. Aguarde um instante e tente de novo."; o texto não muda durante a nova tentativa) com "Tentar de novo" (laranja, 44px, ícone) e "Sair" (ghost, 44px). Durante a nova tentativa só "Tentar de novo" fica desativado (só por `aria-disabled="true"`, sem perder o foco; novos acionamentos são ignorados). `h1` só para leitor de tela.

### Sair
Remove só a conta atual, neste navegador, e limpa os dados em cache, mesmo se o servidor de login falhar. Com outra conta salva, passa à usada mais recentemente e recarrega em `/`; sem outra, leva a `/login`. Vale no menu, em sem permissão, em criar equipe e no erro de sessão (andamento: ver "Casca e projetos" > "Troca de conta"). Depois de "Sair", o próximo login nesta aba não volta ao endereço anterior; quando a sessão expira, ele volta.

### Foco e telas estreitas
- Anel de foco em acento em botões e campos. Ordem do Tab igual à ordem visual.
- Em 375px: margens de 16px, cartão com padding 20, ações quebram linha se faltar espaço, sem rolagem horizontal. Botões 48px (44px dentro de faixa).

## Casca e projetos (fase 1)

Vale sobre o que as seções acima descrevem para busca, menu do avatar e menu lateral. Cada artboard é responsivo: abra em 375px para ver a tela estreita.

### Rotas e artboards
| Rota | Situação | Tela |
|---|---|---|
| `/p/:projeto` | board (ver "Board e modal do ambiente (fase 1)") | `App-Board` |
| `/p/:projeto/historico` | histórico (ver "Histórico (fase 1, história 11)") | `App-Historico` |
| `/p/:projeto/configuracoes` | painel "Projeto" | `App-Projeto-Config` |
| `/equipe` | visão geral da equipe, sem projeto atual (ver "Visão geral da equipe (navegação 03)") | `App-Equipe-Visao-Geral`, `-Estados` |
| `/equipe/membros` | membros e convites, sem projeto atual (ver "Membros e convites (fase 1)") | `App-Equipe-Membros` |
| `/` | membro sem projeto ativo | `App-Projetos-Vazio` |
| `/p/:projeto` e filhas | projeto inexistente, arquivado ou de outra equipe | `App-Projeto-Nao-Encontrado` |
| rotas da casca (exceto membros) | carregando a lista | `App-Projetos-Carregando` |
| rotas da casca | falha sem dados (em membros, a faixa acima da página) | `App-Projetos-Erro` |
| rotas da casca | falha com dados na tela | `App-Projetos-Atualizacao-Falha` |
| (casca) | menu lateral recolhido; aberto em tela estreita; nomes longos | `App-Casca-Recolhida`, `App-Casca-Menu-Aberto`, `App-Casca-Nomes-Longos` |
| (casca) | menu recolhido com o painel da equipe aberto | `App-Casca-Equipe-Recolhida` |
| (casca) | seletor de projeto aberto | `App-Casca-Seletor-Aberto`, `App-Casca-Seletor-Longo` |
| (casca) | menu do usuário, uma conta | `App-Menu-Usuario`, `App-Menu-Usuario-Sem-Projeto` |
| (casca) | menu do usuário, várias contas | `App-Menu-Usuario-Contas`, `-Limite`, `-Longos` |
| (casca) | saindo | `App-Menu-Usuario-Saindo` |
| (casca) | falha ao adicionar uma conta | `App-Conta-Falha` |
| (modal) | novo projeto | `App-Projeto-Novo`, `-Erro`, `-Conflito`, `-Enviando`, `-Falha` |
| (modal) | renomear | `App-Projeto-Renomear`, `-Erro`, `-Enviando`, `-Falha` |
| (modal) | arquivar | `App-Projeto-Arquivar`, `-Ultimo`, `-Enviando`, `-Falha` |

`App-Menu-Equipe` continua como referência das histórias seguintes. `App-Config` mostra a subpágina Projeto e `App-Config-Subpagina` a de Ambientes, com o grupo "Configurações" aberto no menu (navegação 02); `App-Projeto-Config` detalha só o painel "Projeto". `App-Projeto-Provisorio` saiu das rotas.

### Larguras
- Um corte só: **estreita abaixo de 768px** (`max-width: 767.98px`; `md` do Tailwind para cima é larga).
- Larga: menu lateral ao lado do conteúdo, sem quebra de linha (`flex-nowrap`, conteúdo `flex-1 min-w-0`). Conteúdo com `px-6 pt-5 pb-12`.
- Estreita: `px-4` na nav e no conteúdo. A nav tem duas linhas: botão do menu e logo; depois seletor (largura `calc(100% - 56px)`) e avatar. A ordem visual segue a do Tab. Menu lateral recolhido não é exibido (resta o botão da nav); aberto ocupa a largura toda, acima do conteúdo, com borda inferior, e empurra a página.
- Uma única escolha salva para as duas larguras. Sem escolha: expandido na larga, fechado na estreita. Navegar não fecha o menu.
- **Largura do menu aberto** (larga, navegação 01): arrastando a alça na borda direita, entre **244px** (padrão) e **360px**, e nunca a ponto de deixar o conteúdo com menos de 480px. O conteúdo muda de largura junto. Guardada no navegador com a escolha (`env.sidebar`); valor inválido volta ao padrão. Recolhido continua em 68px, sem alça. Estreita: sem alça.

### Casca
- Ordem do Tab: botão do menu, logo, seletor, avatar, menu lateral (com a alça de largura depois do "Recolher"), conteúdo. Sem busca.
- **Casca presa** (navegação 01; telas `App-Casca-Nav-Escondida` e `App-Casca-Menu-Largo`): nav e menu ficam no fluxo (`sticky`, nunca `fixed`), para o conteúdo não ficar por baixo. A nav ganha fundo `bg`, para o conteúdo não aparecer por baixo.
  - Nav: some ao rolar 48px para baixo (só depois de passar a própria altura) e volta ao rolar 12px para cima. A linha de acento (`.accent-line`) fica dentro da nav, no alto, e vai com ela. Não some com o foco de teclado dentro dela (`:focus-visible`; o foco de um clique ou toque não a segura); o foco de teclado entrando nela a mostra. Com `prefers-reduced-motion`, não some e não anima.
  - Menu lateral (larga): preso na altura da janela, com a mesma borda e fundo; o topo é a base da nav visível, ou o topo da janela quando ela some, e anima junto com a nav (200ms). Nunca passa por cima da nav. O grupo Equipe e o "Recolher"/"Expandir" ficam sempre à vista na base; o miolo (o projeto aberto e as seções) rola por dentro.
  - Estreita: o menu continua empilhado e rola com a página; só a nav some e volta.
  - O foco levado por programa (o título) não fica sob a nav (`scroll-padding-top`).
- **Alça de largura:** área de ~12px na borda direita do menu (exceção à regra de 44px, com equivalente completo por teclado), linha de 1px em `line-strong`, `accent` em hover e arraste; no foco de teclado, sem o anel global, a linha vira 3px em `accent`; cursor `col-resize`. `role="separator"`, vertical, nome "Largura do menu lateral", com valor atual, mínimo e máximo. Setas ±16px (com Shift ±64px), `Home` = mínimo, `End` = máximo; duplo clique volta a 244px.
- Logo é link para `/`, nome acessível ".env, início", altura 44.
- Foco: anel de acento (`:focus-visible`) em todos os controles.
- **Contador de pedidos** (fase 4, 01c): para o admin, um selo com o número de pedidos de entrada pendentes aparece no botão da equipe, no quadrado recolhido e no item "Membros" (`aria-label` "N pedidos esperando"); some em zero. Atualiza a cada 60 s e ao voltar o foco para a aba. Membro comum não vê.
- **Grupo Equipe** (navegação 03; telas `App-Equipe-Visao-Geral`, `App-Casca-Equipe-Recolhida`; as `App-Casca-*` mostram o botão fechado): substitui o bloco estático que ficava no alto. Fica no rodapé, antes de "Recolher", dentro de uma `nav "Equipe"`. O botão tem largura total, 44px, fundo `surface` sem borda, o nome inteiro da equipe (14/600 `fg`, reticências e `title`; é o nome acessível) e um chevron para cima à direita que gira aberto; `aria-expanded` e `aria-controls`. Os itens, Visão geral (`/equipe`), Membros (`/equipe/membros`) e Conexões (`/equipe/conexoes`), ficam **acima** do botão (antes dele no Tab) e o miolo rola por dentro, então abrir nunca tira o botão nem "Recolher" da tela. Abrir pelo botão leva o foco ao primeiro item; Esc na lista fecha e devolve o foco ao botão. O grupo abre sozinho ao entrar numa página da equipe (não fecha o que a pessoa abriu) e não guarda estado; nelas o botão fica em `accent`, mesmo fechado, e o item atual tem `aria-current="page"`. Escolher um item deixa o foco nele. Aparece sempre, com ou sem projeto.
- **Menu lateral é o menu do projeto aberto** (navegação 05, [spec](../../superpowers/specs/2026-12-10-menu-do-projeto-design.md)): não lista projetos. Trocar e criar projeto só pelo seletor da nav. As telas `App-Casca-*` são a referência do menu; as demais telas ainda mostram a lista antiga de projetos e o bloco estático da equipe no alto do menu (antes da navegação 03) e não foram redesenhadas só por isso.
- Aberto: `nav "Seções do projeto"` com o nome do projeto como título (texto 14/600 `fg`, sem link, reticências e `title`) e, abaixo, Board, Histórico e Configurações como itens principais, sem recuo (`aria-current="page"` na seção).
- **Grupo Configurações** (navegação 02; telas `App-Config-Subpagina`, `App-Casca-Config-Recolhida`): "Configurações" é um botão (não link) com `aria-expanded`, `aria-controls` e um chevron à direita que gira aberto; só abre e fecha. Abaixo, os subitens Projeto, Ambientes, Serviços, Regras, Deploys e Leituras das conexões (links de 44px, texto alinhado ao rótulo do grupo, sem ícone), o atual com `aria-current="page"`. O grupo abre sozinho ao entrar em Configurações (não fecha o que a pessoa abriu) e não guarda o estado. Dentro de Configurações o botão fica em `accent`, mesmo fechado. Escolher um subitem deixa o foco nele.
- Recolhido: ícones das seções; na base, separador, o quadrado da equipe (sigla, `avatar`, borda `line-strong`) e "Expandir menu lateral". O quadrado (nome acessível e `title` = nome da equipe) abre um painel flutuante à direita, alinhado pela base (cresce para cima), com o nome da equipe como rótulo e os três itens; Esc e clique fora devolvem o foco ao quadrado, escolher um item leva o foco ao `h1`. Nas páginas da equipe o quadrado fica marcado (borda e texto `accent`). O ícone de Configurações abre um painel flutuante à direita (240px, como o menu do usuário: `surface`, borda `line-strong`, sombra), com o rótulo "Configurações" e os seis subitens como itens de menu, o atual em `accent`. Esc e clique fora devolvem o foco ao ícone; escolher um subitem leva o foco ao `h1` da subpágina. Dentro de Configurações o ícone fica marcado.
- Estreita: os grupos abrem em linha no menu empilhado; o da Equipe abre **para baixo** (itens depois do botão) e abrir não move o foco.
- Sem projeto atual (`/equipe`, `/equipe/membros`, `/equipe/conexoes`, não encontrado): o alto do menu mostra a dica "Nenhum projeto aberto. Escolha um no seletor." (equipe sem nenhum projeto: "Nenhum projeto ainda. Crie um no seletor."; 13px, `fg-muted`; só no menu aberto e não durante o carregando ou a falha da lista); na base, o grupo Equipe e o "Recolher"; seletor com "escolher".
- Carregando a lista: no lugar do título e das seções, uma barra e três linhas (texto "Carregando projeto" só para leitor de tela, `aria-busy` na `nav`). Falha: o menu não mostra seções (a página explica a falha).
- Seletor: prefixo `~/projetos/` e slug; escolher leva ao board. A última linha da lista, depois de um separador, é **"Novo projeto"** (ícone `Plus`, Inter em `fg-muted`), que abre o modal sem trocar o projeto; Esc ou Cancelar devolvem o foco ao seletor. Sem projeto atual, "escolher"; desativado com "carregando…" ou "indisponível"; equipe sem projeto, "nenhum", ativo só para "Novo projeto".

### Menu do usuário
O avatar da nav é da **pessoa** (navegação 04; telas `App-Menu-Usuario*`): 44px, redondo, iniciais dela sobre `accent`; o nome acessível é o nome dela. Ele não se confunde com o quadrado da equipe no menu lateral.

O menu, de cima para baixo: cabeçalho (avatar de 40px, nome, e-mail e a linha "Equipe <nome>", que é informação, não link), separador e as contas (ver "Troca de conta"). Sem Membros, Conexões (grupo Equipe do menu lateral), Configurações (grupo do menu lateral) e sem troca ou criação de equipe.

- **Nome do menu:** o nome da pessoa; o e-mail e a linha da equipe são a descrição dele, para o leitor de tela.
- **Conta sem nome** (nome vazio, igual ao e-mail ou "Sem nome"): o e-mail faz o papel do nome (iniciais, nome do botão) e o cabeçalho o mostra uma vez só.
- **Fechar:** Esc, clique fora e escolher um item fecham; o foco volta ao avatar (exceção: "Troca de conta" > Andamento).
- As telas fora de `App-Menu-Usuario*` e `App-Casca-*` ainda mostram o avatar quadrado da equipe (antes da navegação 04) e não foram redesenhadas só por isso.

### Troca de conta
Comportamento na [spec da troca de conta](../../superpowers/specs/2026-11-29-troca-de-conta-design.md). Componentes: COMPONENTS.md > "Itens de conta".

| Situação | Depois do cabeçalho e do separador, nesta ordem |
|---|---|
| 1 conta | "Adicionar conta", "Sair" |
| 2 a 4 contas | contas, "Adicionar conta", "Sair", separador, "Sair de todas as contas" |
| 5 contas | igual, com "Adicionar conta" desativado e a dica "limite de 5 contas" |
| lista indisponível (armazenamento bloqueado) | "Sair" |

- **Ordem das contas:** a de entrada. A atual é marcada no lugar onde está; trocar não reordena.
- **Escolher:** outra conta recarrega a página em `/` (sem indicação de andamento); a atual só fecha o menu, sem recarregar.
- **Teclado:** setas percorrem os itens ativos, Enter ou Espaço escolhem; digitar a inicial salta (padrão do Radix). Foco inicial e volta ao avatar como hoje.
- **Leitor de tela:** grupo "Contas"; cada conta é lida com nome, e-mail e marcada ou não.
- **Altura:** o painel rola inteiro quando não cabe (5 contas em 375×667 rolam). O item focado entra na área visível. Sem cabeçalho ou rodapé fixos.
- **375px:** o painel mantém 320px (no máximo a largura da tela menos 32px); nomes e e-mails quebram em quantas linhas precisarem, sem rolagem horizontal.
- **Sem estados de vazio ou carregando:** a lista é local e lida ao abrir o menu; há sempre ao menos a conta em uso.
- **Adicionar conta:** o menu fecha e o navegador vai ao Google, sem indicação própria. Na volta, o carregando é o de `App-Sessao-Carregando`.

**Andamento de "Sair" e "Sair de todas as contas"** (sem rede podem levar cerca de 30 s)
- No menu: ele continua aberto, o item acionado mantém o foco e o rótulo, ganha a dica "saindo…" e ignora novos acionamentos; as contas, "Adicionar conta" e a outra saída ficam desativadas. "Membros" e "Conexões" continuam ativos. Fechar o menu não cancela; reabrir mostra o mesmo estado.
- Anúncio: texto só para leitor de tela "Saindo…" numa região `role="status" aria-live="polite"` fora do painel, que existe antes de ter texto.
- Em sem permissão, criar equipe e erro de sessão: o botão "Sair" fica com `aria-disabled="true"` (mantém o foco, ignora novos acionamentos) e a linha `role="status"` "Saindo…" aparece abaixo das ações (padrão "Em envio" de COMPONENTS.md > Button).
- Não há estado de falha: a cópia local é apagada mesmo que o servidor falhe.

**Falha ao adicionar** (`App-Conta-Falha`)
- `Banner` laranja no topo do conteúdo da casca, acima das faixas de projetos e do cabeçalho da página, também enquanto a lista de projetos carrega ou se ela falhar.
- Título "Não foi possível adicionar a conta". Detalhe: "O login não foi concluído ou este navegador já tem 5 contas. As contas salvas continuam como estavam." Um texto fixo para desistência, erro e limite; nunca o texto vindo da URL.
- Ação "Fechar" (nome acessível "Fechar aviso"). Não some por tempo. Some ao fechar, ao pedir "Adicionar conta" de novo e ao recarregar, trocar ou sair; navegar entre as páginas da casca não o remove. Depois de sumir, não volta.
- Foco: ao aparecer, não se move (`role="alert"` anuncia). Ao fechar, vai ao `h1` da página; se ele ainda não existir, vai quando aparecer.
- Sem sessão anterior, o retorno com erro segue para `App-Login-Erro`, sem este aviso.

### Páginas
Cabeçalho de página (`PageHeader`): caminho em mono e `h1`.

| Página | Caminho | `h1` | Corpo |
|---|---|---|---|
| Board | `~/projetos/:projeto` | Board | ver "Board e modal do ambiente (fase 1)" |
| Histórico | `~/projetos/:projeto/historico` | Histórico | ver "Histórico (fase 1, história 11)" |
| Configurações | `~/projetos/:projeto/configuracoes/:painel` | o nome do painel ("Ambientes") | um painel por subpágina (ver "Configurações do projeto (fase 1)" > Subpáginas) |
| Visão geral | `~/equipe` | o nome da equipe | ver "Visão geral da equipe (navegação 03)" |
| Membros | `~/equipe/membros` | Membros | ver "Membros e convites (fase 1)" |

- **Nenhum projeto:** `env project list`, `h1` "Nenhum projeto ainda", "Crie um projeto para organizar os ambientes de homologação da equipe.", `> Criar projeto`.
- **Não encontrado:** `env status --project=:slug`, `h1` "Projeto não encontrado", "O endereço pode estar errado, ou o projeto foi arquivado.", link `> Voltar ao início` (destino: projeto padrão, senão o primeiro, senão `/`). O texto não distingue projeto de outra equipe.
- **Carregando:** esqueleto de cabeçalho e painel, `role="status"`, `aria-busy="true"`, "Carregando projetos" e `h1` "Projeto", ambos só para leitor de tela.
- **Falha sem dados:** `Banner` laranja "Não foi possível carregar os projetos" / "Confira sua conexão e tente de novo." com "Tentar de novo"; `h1` só para leitor de tela "Falha ao carregar os projetos". Durante a nova tentativa o botão fica desativado, sem perder o foco (ver "Membros e convites" > Destino do foco).
- **Membros sem a lista:** `/equipe/membros` (e também `/equipe` e `/equipe/conexoes`) não depende dos projetos. A página aparece enquanto a lista carrega (sem o esqueleto de projetos) e, se ela falhar, com a faixa "Não foi possível carregar os projetos" acima da página, sem o `h1` oculto (a página já tem o dela).
- **Falha com dados:** `Banner` laranja no topo do conteúdo, "Não foi possível atualizar os projetos" / "Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.", com "Tentar de novo". A tela continua.

### Criar, renomear e arquivar
| Modal | Título | Ações | Enviando | Faixa de erro |
|---|---|---|---|---|
| Criar | Novo projeto | `> Criar projeto`, Cancelar | "Criando o projeto…" | "Não foi possível criar o projeto" |
| Renomear | Renomear projeto | `> Salvar`, Cancelar | "Salvando o nome…" | "Não foi possível renomear o projeto" |
| Arquivar | Arquivar projeto | `Arquivar projeto` (laranja, ícone `Archive`), Cancelar | "Arquivando o projeto…" | "Não foi possível arquivar o projeto" |

- Criar: começa vazio; campos "Nome do projeto" e "Endereço" (mono, dica "Letras minúsculas, números e hífens, de 2 a 40 caracteres. Não dá para mudar depois."). O endereço acompanha o nome até ser editado. Foco inicial no nome. Textos de erro: "Informe o nome do projeto.", "Informe o endereço." (endereço vazio), "Use letras minúsculas, números e hífens, sem hífen no começo ou no fim." (formato), demais mensagens do schema; 409 no campo Endereço, "Este endereço já é usado por um projeto, mesmo que arquivado.", sem faixa. Foco no primeiro campo com erro.
- Renomear: nome preenchido, foco nele, dica "O endereço :slug não muda." (slug em mono). Salvar é a confirmação.
- Arquivar: "Arquivar o projeto **:nome**?" e a lista "Ele some das listas de toda a equipe.", "Não dá para desfazer pelo app.", "O endereço :slug continua reservado e não pode ser usado em outro projeto.". No último projeto, caixa laranja com ícone: "Este é o último projeto da equipe. Depois de arquivar, será preciso criar outro.".
- Enviando: só o botão principal fica desativado, com o mesmo rótulo; a linha `role="status"` fica no rodapé. Fechar não cancela o pedido já enviado.
- Erro geral: `Banner` laranja no fim do corpo, detalhe com a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). O modal fica aberto com o digitado. Em 404 (outra pessoa arquivou), a lista é atualizada e a tela passa a "Projeto não encontrado".
- Dois envios no mesmo instante em "Criar projeto" ou "Salvar" mandam um pedido só; depois de uma falha dá para enviar de novo.
- 409 ao criar: a lista de projetos é atualizada atrás do modal, que continua aberto.
- Um projeto que chega em segundo plano não fecha "Novo projeto" aberto em `/`. Se o modal aberto por "Criar projeto" for fechado sem criar, já havendo projeto, a tela passa ao board dele.
- **Saída de "Nenhum projeto ainda":** sempre que ela sair porque chegou um projeto (o próprio, inclusive com o modal fechado durante o envio, ou o criado por outra pessoa), o foco vai ao `h1` da página de destino. Fechado durante o envio, o foco volta antes a "Criar projeto" e só passa ao `h1` quando o projeto chega. Um modal aberto pelo menu lateral continua aberto, com o foco e o digitado. Abrir `/` já havendo projetos não move o foco.
- Sucesso: criar leva ao board do novo e põe o foco no `h1`, de onde quer que o modal tenha sido aberto; renomear fecha, devolve o foco ao botão "Renomear" e atualiza menu e painel; arquivar leva ao primeiro projeto restante ou a `/` e põe o foco no `h1`.
- Fechar sem concluir (X, Esc, Cancelar, clique fora) devolve o foco ao botão que abriu; reabrir começa limpo.

### Painel "Projeto"
Em Configurações: `h2` "Projeto", "Nome" e "Endereço" (mono, só leitura) em lista de definição, botões "Renomear" (ghost, 44) e "Arquivar" (laranja, 44, ícone `Archive`).

## Telas carregadas à parte e pedidos sem resposta (fase 3, história 02)

Sem artboard: só componentes que já existem.

- **Carregando uma tela:** `Skeleton` (um título e um bloco) com `role="status"` e o texto "Carregando a tela" para leitor de tela. Nas telas sem a casca, dentro da moldura das telas de acesso.
- **O arquivo da tela não veio** (aba aberta durante um deploy): faixa "Não foi possível carregar a tela." / "Pode ter saído uma versão nova do app. Recarregue a página.", com o botão "Recarregar". A nav continua na tela.
- **Envio sem resposta no prazo:** "A resposta demorou demais. Atualize a tela antes de tentar de novo: a alteração pode ter sido feita.", no lugar de falha do próprio formulário. Consulta sem resposta mostra o mesmo texto de sem conexão.

## Visão geral da equipe (navegação 03)

Rota `/equipe`, dentro da casca, sem projeto atual, aberta pelo grupo Equipe do menu lateral. Os resumos são só leitura, iguais para admin e membro; usam o que a API já devolve (`/me`, `/members`, `/connections`). Não depende da lista de projetos. Telas `App-Equipe-Visao-Geral` e `App-Equipe-Visao-Geral-Estados`. Desde a fase 4 (01c) a página também tem **Aparecer na busca** e **Sair da equipe** (abaixo).

- **Aparecer na busca** (`App-Equipe-Visao-Geral-Visibilidade`, `-Visibilidade-Membro`): painel com um `Switch` ("Aparece na busca" / "Oculta da busca"), a frase "Com a opção ligada, quem não tem equipe acha a equipe pelo nome e pode pedir para entrar. A busca mostra só o nome e o endereço." e a dica "Pedidos que já esperam continuam valendo se você ocultar a equipe." Só o admin altera; o membro vê o estado com `aria-disabled` e "Só admins mudam esta opção." A equipe nasce oculta.
- **Sair da equipe** (`App-Equipe-Visao-Geral-Sair`, `-Sair-Ultimo-Admin`, `-Sair-Unico`): painel com o botão `Sair da equipe` (laranja), para qualquer membro, que abre uma confirmação: "Você perde o acesso a esta equipe, aos projetos e aos ambientes dela." Quem é o único admin e há outros membros vê o aviso "Você é o único admin da equipe. Torne outra pessoa admin em Membros antes de sair." e o botão leva a Membros; quem é a única pessoa vê que a equipe fica vazia e oculta. Depois de sair, a pessoa vai à tela de escolha (`/onboarding`) com o foco no título.

- **Cabeçalho:** `PageHeader` com `~/equipe` e `h1` = o nome da equipe ("Acme", quebra onde precisar). Abaixo, "Endereço" (`fg-muted`) e o slug em mono (`acme`), sem domínio.
- **Painéis** (lado a lado na larga, empilhados na estreita), cada um com `h2` e um link no fim, que funciona em qualquer estado:
  - **Membros:** "N pessoas · N admins" (singular com 1) e, abaixo, "N convites pendentes" ou "Nenhum convite pendente". Link `Ver membros` (seta).
  - **Conexões:** uma linha por conexão, em ordem de nome: nome (600), "tipo · plataforma" (`fg-muted`) e o estado com ponto e texto (as cores da página Conexões; nunca só a cor). Sem conexão: "Nenhuma conexão ainda.". Link `Ver conexões`.
- **Carregando:** cada painel mostra o próprio esqueleto (duas barras) com `role="status"`, `aria-busy` e "Carregando membros"/"Carregando conexões" só para leitor de tela.
- **Falha:** só o painel que falhou mostra "Não foi possível carregar o resumo." com ícone laranja e "Tentar de novo" (o mesmo botão das faixas, desativado durante a nova tentativa); o outro continua. Com dados na tela, uma falha ao atualizar não muda nada (o resumo continua).
- **Foco:** chegar pelo menu recolhido leva o foco ao `h1`; pelo menu aberto, fica no item. Sem outro destino de foco.

## Membros e convites (fase 1)

Rota `/equipe/membros`, dentro da casca, sem projeto atual. `PageHeader` com `~/equipe/membros` e `h1` "Membros". Substitui o marcador "Em breve". Componentes: ver COMPONENTS.md > "Membros e convites". Não há foto: o `Avatar` mostra iniciais. Nada fica na URL.

### Artboards
| Situação | Tela |
|---|---|
| pedidos de entrada (admin), com pedidos e sem pedidos | `App-Equipe-Membros-Pedidos`, `-Pedidos-Vazio` |
| pedido: aprovar (com o papel), recusar, falha (pessoa já entrou em outra equipe) | `App-Equipe-Membros-Pedido-Aprovar`, `-Pedido-Recusar`, `-Pedido-Falha` |
| admin | `App-Equipe-Membros` |
| membro comum | `App-Equipe-Membros-Membro` |
| sem convites pendentes | `App-Equipe-Membros-Sem-Convites` |
| carregando | `App-Equipe-Membros-Carregando` |
| falha sem dados | `App-Equipe-Membros-Erro` |
| falha ao atualizar, com dados | `App-Equipe-Membros-Atualizacao-Falha` |
| nomes e e-mails longos | `App-Equipe-Membros-Longos` |
| convite criado (foco no campo) | `App-Equipe-Membros-Convidado` |
| convite: formato, já é membro, já convidado | `App-Equipe-Membros-Convite-Erro`, `-Convite-Membro`, `-Convite-Pendente` |
| convite: enviando, erro geral | `App-Equipe-Membros-Convite-Enviando`, `-Convite-Falha` |
| cancelar convite: confirmação, enviando, já aceito | `App-Equipe-Membros-Cancelar`, `-Cancelar-Enviando`, `-Cancelar-Falha` |
| remover: outra pessoa, enviando, a si mesmo, último admin | `App-Equipe-Membros-Remover`, `-Remover-Enviando`, `-Remover-Si`, `-Remover-Falha` |
| papel: tornar admin, tornar membro, o próprio, último admin | `App-Equipe-Membros-Papel`, `-Papel-Membro`, `-Papel-Si`, `-Papel-Falha` |

### Estrutura
- **Pedidos de entrada** (fase 4, 01c; só o admin vê): painel `h2` "Pedidos de entrada" com o número de pedidos num selo (`aria-label` "N pedidos esperando"), **antes** de "Convidar pessoa". Uma linha por pedido pendente (do mais antigo ao mais novo): iniciais (ou a foto da conta), nome (600), e-mail, "Pediu em <data>", e as ações `Recusar` (secundário) e `Aprovar` (acento), com `aria-label` que traz nome e e-mail. `Aprovar` abre um modal com a escolha do papel (Membro por padrão, ou Admin) e a explicação dos papéis; `Recusar` abre uma confirmação ("Nenhum aviso é enviado."). Se o pedido já foi decidido por outro admin ou cancelado pela pessoa, o modal mostra a mensagem da API e a lista se atualiza; se a pessoa já entrou em outra equipe, "Esta conta já faz parte de uma equipe." e o pedido some. Sem pedidos: "Nenhum pedido esperando. A equipe só recebe pedidos se estiver liberada na busca (Visão geral)." O texto de "Convidar pessoa" passa a "A pessoa vê o convite ao entrar com o Google e escolhe se aceita." O contador também aparece no menu (abaixo).
- **Admin**, nesta ordem: painel "Convidar pessoa", painel "Pessoas na equipe", painel "Convites pendentes".
- **Membro comum:** a nota "Só admins convidam pessoas, removem membros e mudam papéis." e as duas listas, sem formulário nem ações.
- Membros e convites na ordem da API. A própria linha leva "(você)". A admin as ações aparecem em todas as linhas, inclusive a própria e a do último admin (quem recusa é a API, e a explicação aparece no modal).
- Cada convite mostra e-mail, "Convidado em dd/mm/aaaa" (fuso do navegador, em `<time>`), papel e, para admin, "Cancelar convite". Sem pendentes: "Nenhum convite pendente."
- Rótulos de papel: "Admin" e "Membro".

### Convite
- Texto do painel: "A pessoa entra na equipe no primeiro login com o Google, usando o e-mail convidado."
- Campos "E-mail" (`type="email"`, `autocomplete="off"`, sem correção nem maiúscula automática) e "Papel" (`Select`, padrão "Membro", opções "Membro" e "Admin"). Botão `> Convidar`; Enter no campo envia.
- Aviso permanente, como dica do campo E-mail (entra na descrição acessível), com ícone `Info`: "Nenhum e-mail é enviado; avise a pessoa."
- Erros abaixo da dica: "Informe o e-mail.", "Informe um e-mail válido.", "O e-mail pode ter no máximo 254 caracteres.", "Essa pessoa já faz parte da equipe.", "Já existe um convite pendente para este e-mail.". Erro do papel ("Escolha o papel.") abaixo do `Select`. Os 409 aparecem só no campo, sem faixa.
- Enviando: só "Convidar" fica desativado; a linha `role="status"` diz "Criando o convite…".
- Sucesso: o campo é limpo (o que foi digitado no e-mail durante o envio fica, inteiro e sem erro), o papel volta a "Membro", o pendente entra na lista e a mesma linha de situação diz "Convite criado para :email. Nenhum e-mail é enviado; avise a pessoa." (com `Check`; o e-mail é o devolvido pela API). Some no próximo envio.
- Erro geral: `Banner` laranja entre os campos e o botão, "Não foi possível criar o convite", com a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). O digitado fica.
- Falha com o campo E-mail alterado durante o envio (inclusive apagado): qualquer que seja o erro, o campo fica sem marca de erro, com o texto novo e o papel escolhido, e a mesma faixa, acima do botão, diz "O convite para :email falhou. :motivo" (o e-mail enviado, já normalizado). O foco vai ao campo E-mail. Some no próximo envio. Com o campo inalterado, o erro aparece como descrito acima.

### Confirmações
Toda ação de linha abre um `Modal`. Nada é enviado antes de confirmar.

| Ação | Título | Corpo | Botões | Enviando | Faixa de erro |
|---|---|---|---|---|---|
| Cancelar convite | Cancelar convite | "Cancelar o convite de **:email**?" · lista: "A pessoa não poderá entrar na equipe com este convite." / "Para liberar o acesso depois, convide de novo." | `Cancelar convite` (laranja, `X`), "Manter convite" | "Cancelando o convite…" | "Não foi possível cancelar o convite" |
| Remover outra pessoa | Remover membro | "Remover **:nome** (:email) da equipe?" · lista: "A pessoa perde o acesso na próxima ação no app." / "Um convite pendente para este e-mail também é cancelado." / "Para voltar, ela precisa de um novo convite." | `Remover membro` (laranja, `UserMinus`), "Cancelar" | "Removendo o membro…" | "Não foi possível remover o membro" |
| Remover a si mesmo | Remover seu acesso | "Remover **o seu próprio acesso** (:email) à equipe :equipe?" · caixa de aviso: "Você perde o acesso agora. Para voltar, um admin precisa convidar você de novo." | `Remover meu acesso` (laranja, `UserMinus`), "Cancelar" | "Removendo seu acesso…" | "Não foi possível remover seu acesso" |
| Tornar admin | Tornar admin | "Tornar **:nome** (:email) admin da equipe?" · lista: "Admins convidam pessoas, cancelam convites, removem membros e mudam papéis." | `> Tornar admin` (accent), "Cancelar" | "Mudando o papel…" | "Não foi possível mudar o papel" |
| Tornar outra pessoa membro | Tornar membro | "Tornar **:nome** (:email) membro da equipe?" · lista: "A pessoa deixa de convidar, cancelar convites, remover membros e mudar papéis." / "Ela continua com acesso aos projetos." | `> Tornar membro` (accent), "Cancelar" | "Mudando o papel…" | "Não foi possível mudar o papel" |
| Rebaixar a si mesmo | Tornar membro | "Mudar **o seu próprio papel** (:email) para membro?" · caixa de aviso: "Você perde agora as ações de admin e não consegue desfazer sozinho. Outro admin precisa tornar você admin de novo." | `> Tornar membro` (accent), "Cancelar" | "Mudando o papel…" | "Não foi possível mudar o papel" |

- Enviando: só o botão principal fica desativado, com o mesmo rótulo. Fechar não cancela o pedido já enviado.
- Falha: o modal fica aberto, com a faixa no fim do corpo e a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). Último admin: "A equipe precisa de pelo menos um admin. Torne outra pessoa admin antes.".
- 404 ou convite já aceito: a faixa aparece, a lista é atualizada atrás e o botão principal continua desativado (repetir não adianta). O modal mantém o nome e o e-mail de quando abriu.
- Sucesso: o modal fecha e a lista muda.
- Quem deixa de ser admin (rebaixamento próprio ou `FORBIDDEN`) perde na hora formulário, ações e modal aberto, e passa a ver a visão de membro. Num `FORBIDDEN` as listas também são consultadas de novo. Quem perde o acesso (`NOT_INVITED` ou remoção própria) vai a "sem permissão" na primeira recusa do servidor, mesmo que a nova consulta da conta falhe.

### Estados da página
- Carregando: cabeçalho real e esqueleto das duas listas, `role="status"`, `aria-busy="true"`, "Carregando membros" para leitor de tela. O formulário só aparece com os dados.
- Falha sem dados: `Banner` laranja "Não foi possível carregar os membros" / "Confira sua conexão e tente de novo." com "Tentar de novo" (desativado durante a nova tentativa, sem perder o foco).
- Falha ao atualizar: `Banner` laranja abaixo do cabeçalho, "Não foi possível atualizar os membros" / "Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.", com "Tentar de novo". A tela continua.

### Destino do foco
| Momento | Foco |
|---|---|
| abrir a página | nada muda (sem foco automático no campo) |
| enviando o convite | onde estava; "Convidar" mantém o foco (desativado só por `aria-disabled`) |
| erro de validação ou 409 no convite | campo com erro (E-mail; "Papel" se o erro for só dele) |
| convite criado, ou erro geral do convite | campo E-mail |
| abrir um modal | botão "Fechar" (padrão do `Modal`) |
| enviando num modal, com o foco no botão principal | botão de desistir ("Cancelar" ou "Manter convite"), onde fica se houver falha |
| fechar por X, Esc, clique fora, "Cancelar" ou "Manter convite" | botão que abriu |
| cancelar convite com sucesso | `h2` "Convites pendentes" |
| remover outra pessoa com sucesso | `h2` "Pessoas na equipe" |
| mudar o papel de outra pessoa | o botão que abriu, agora com o rótulo novo (o mesmo elemento) |
| rebaixar a si mesmo | `h2` "Pessoas na equipe" |
| o botão que abriu sumiu (404, já aceito, perda do papel) | `h2` da seção de onde veio |
| remover a si mesmo | `h1` de "sem permissão" |
| "Tentar de novo": durante a tentativa e se ela falhar | o próprio botão |
| "Tentar de novo" com sucesso, na falha dos membros | `h2` "Pessoas na equipe" |
| "Tentar de novo" com sucesso, na falha dos projetos | `h1` da página mostrada |

O foco nunca termina no `body`. Os dois `h2` das listas têm `tabIndex={-1}`.

Quem tira o foco de "Tentar de novo" durante a tentativa não é puxado de volta.

"Convidar", "Tentar de novo" e "Continuar com Google" desativados usam `aria-disabled="true"` (nunca `disabled`, que perde o foco), com a aparência de desativado, e ignoram novos acionamentos.

### Teclado e telas estreitas
- Ordem do Tab, depois da casca: E-mail, Papel, "Convidar", ações das linhas de cima para baixo (mudar papel antes de remover), convites.
- Abaixo de 768px: campos empilhados, "Convidar" na largura toda; em cada linha, identidade, depois o papel, depois as ações dividindo a largura. Nomes e e-mails quebram (nunca cortam). Sem rolagem horizontal em 375px e 320px.

## Configurações do projeto (fase 1)

### Subpáginas (navegação 02, [ADR 0008](../../adr/0008-configuracoes-em-subpaginas.md))

Desde a navegação 02, cada painel é uma subpágina, aberta pelo grupo "Configurações" do menu lateral:

| Subpágina | Rota | `h1` |
|---|---|---|
| Projeto | `/p/:projeto/configuracoes/projeto` | Projeto |
| Ambientes | `…/ambientes` | Ambientes |
| Serviços | `…/servicos` | Serviços |
| Regras | `…/regras` | Regras |
| Deploys | `…/deploys` | Deploys |
| Leituras das conexões | `…/leituras` | Leituras das conexões |

- `PageHeader` com `~/projetos/:projeto/configuracoes/:painel` e o `h1` acima; o card do painel não tem `h2` e é nomeado pelo `h1` (`aria-labelledby`). O foco de resgate dos painéis vai ao `h1`.
- `/p/:projeto/configuracoes` e qualquer subcaminho desconhecido redirecionam (`replace`) para `/projeto`. O endereço antigo `…/aviso-do-pipeline` redireciona (`replace`) para `…/deploys`, mantendo a query (`?avisos=`).
- Os textos abaixo continuam valendo para o conteúdo de cada painel. Onde dizem "a página" ou "o `h1` Configurações", vale a subpágina do painel. As telas `App-Config-*` de estados mostram a casca antiga (página única); o conteúdo do painel é o que vale.
- "Nenhum serviço cadastrado" no modal: "Cadastre os serviços em [Configurações > Serviços]." com link para `/servicos`. A dica do modal de serviço diz "Configurações > Projeto", também sem link.

### Antes da navegação 02

Rota `/p/:projeto/configuracoes`, dentro da casca. `PageHeader` com `~/projetos/:projeto/configuracoes` e `h1` "Configurações". Quatro painéis, nesta ordem: **Projeto** (ver "Casca e projetos" > Painel "Projeto"), **Ambientes**, **Serviços** e **Regras**. Admin e membro veem e fazem o mesmo. Sem status do ticket vindo da plataforma, liberação automática, busca, Conexões ou troca de equipe. Nada fica na URL. Componentes: ver COMPONENTS.md > "Configurações do projeto".

### Artboards
| Situação | Tela |
|---|---|
| página completa (regras sem alteração: botões desativados) | `App-Config` |
| sem ambientes nem serviços | `App-Config-Vazio` |
| carregando; falha sem dados; falha ao atualizar | `App-Config-Carregando`, `-Erro`, `-Atualizacao-Falha` |
| textos longos | `App-Config-Longos` |
| ambiente: novo, editar | `App-Config-Ambiente-Novo`, `-Ambiente-Editar` |
| ambiente: erro de campo, nome repetido, enviando, falha geral | `App-Config-Ambiente-Erro`, `-Ambiente-Repetido`, `-Ambiente-Enviando`, `-Ambiente-Falha` |
| arquivar: confirmação, enviando, recusado, já arquivado | `App-Config-Arquivar`, `-Arquivar-Enviando`, `-Arquivar-Recusado`, `-Arquivar-Ja-Arquivado` |
| serviços: limite de 50, salvando a ordem, ordem salva, falha ao ordenar | `App-Config-Servicos-Limite`, `-Servicos-Ordenando`, `-Servicos-Movido`, `-Servicos-Ordem-Falha` |
| serviço: novo, editar | `App-Config-Servico-Novo`, `-Servico-Editar` |
| outra pessoa alterou (versão velha): serviço, ambiente, regras | `App-Config-Servico-Conflito`, `App-Config-Ambiente-Conflito`, `App-Config-Regras-Conflito` |
| serviço: erro de campo, nome repetido, enviando, falha geral | `App-Config-Servico-Erro`, `-Servico-Repetido`, `-Servico-Enviando`, `-Servico-Falha` |
| remover: confirmação, enviando, falha, já removido | `App-Config-Remover`, `-Remover-Enviando`, `-Remover-Falha`, `-Remover-Ja-Removido` |
| regras: alterado, lista de prazos, salvando, salvo, erro no campo, falha | `App-Config-Regras-Alterado`, `-Regras-Prazo-Aberto`, `-Regras-Salvando`, `-Regras-Salvo`, `-Regras-Erro`, `-Regras-Falha` |

### Painel "Ambientes"
- Colunas "Nome", "Tipo" (o design antigo dizia "Tag"), "Ambiente no pipeline" e as ações. Só os ativos, na ordem da API (nome).
- Nome em `<EnvName size="inline">`; tipo em `Tag` ("Interno", "Externo", "Base"); Ambiente no pipeline em mono, "—" quando vazio (o travessão é `aria-hidden` e há um "Não informado" só para leitor de tela).
- Ações da linha: "Editar" (ghost, 44) e "Arquivar" (laranja, 44, ícone `Archive`). Nomes acessíveis "Editar :nome" e "Arquivar :nome", com o nome na caixa original.
- No fim, botão de largura total "Novo ambiente" (ícone `Plus`, borda tracejada). O `+` do desenho é o ícone: o nome acessível é "Novo ambiente".
- Vazio: "Nenhum ambiente cadastrado." e o botão.
- **Limite de 50 ativos** (arquivados não contam): com 50 ambientes na lista, "Novo ambiente" fica como "Novo serviço" no limite (ver o painel "Serviços" abaixo; artboard de referência `App-Config-Servicos-Limite`), com "Um projeto pode ter no máximo 50 ambientes." abaixo. Arquivar um libera o botão e tira a frase. Se a lista estiver desatualizada e a API recusar, a mesma mensagem aparece na faixa do modal.

### Painel "Serviços"
- Colunas "Ordem" (posição, em mono), "Serviço", "Repositório" ("—" quando vazio, como acima), "Branch base" e as ações. Lista ordenada (`<ol>`), na ordem da API.
- Ações da linha, nesta ordem: subir e descer (`IconButton` 44×44, `ArrowUp`/`ArrowDown`, nomes "Subir :nome" e "Descer :nome", `title` "Subir"/"Descer"), "Editar" (ghost) e "Remover" (laranja, `Trash2`). Nomes "Editar :nome" e "Remover :nome".
- No fim, "Novo serviço" (como "Novo ambiente"). Vazio: "Nenhum serviço cadastrado." e o botão.
- **Limite de 50:** com 50 serviços na lista, "Novo serviço" fica desativado por `aria-disabled="true"` (continua focável e ignora acionamentos) e, abaixo, "Um projeto pode ter no máximo 50 serviços." (ligada por `aria-describedby`). Se a lista estiver desatualizada e a API recusar, a mesma mensagem aparece na faixa do modal.
- **Ordenar:** um clique envia a lista inteira; um pedido por vez. A lista só muda com a resposta. Os botões das pontas ficam sempre desativados; durante o envio, todos os de subir e descer. Desativado só por `aria-disabled`, nunca `disabled`. "Editar", "Remover" e "Novo serviço" continuam ativos.
- Linha de situação `role="status"` abaixo da lista, sempre presente: "Salvando a ordem…" e, no sucesso, ":nome movido para a posição :n de :total." (nome como digitado). Some no próximo pedido.
- **Falha ao ordenar:** `Banner` laranja abaixo da linha de situação, "Não foi possível mudar a ordem", com a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). A tela mostra a ordem do servidor; em 409 ("A lista de serviços mudou. Confira e tente de novo.") e 404 a lista é atualizada. A faixa não tem botão e some no próximo pedido de ordem.

### Modais de ambiente e de serviço
| Modal | Título | Ações | Enviando | Faixa de erro |
|---|---|---|---|---|
| Novo ambiente | Novo ambiente | `> Criar ambiente`, Cancelar | "Criando o ambiente…" | "Não foi possível criar o ambiente" |
| Editar ambiente | Editar + `EnvName md` | `> Salvar`, Cancelar | "Salvando o ambiente…" | "Não foi possível salvar o ambiente" |
| Novo serviço | Novo serviço | `> Criar serviço`, Cancelar | "Criando o serviço…" | "Não foi possível criar o serviço" |
| Editar serviço | Editar serviço | `> Salvar`, Cancelar | "Salvando o serviço…" | "Não foi possível salvar o serviço" |

- Campos do ambiente: "Nome do ambiente" (mono; dica "Não pode repetir no projeto. Nas telas, aparece em minúsculas."), "Tipo" (`Select`, padrão "Interno"; opções "Interno", "Externo", "Base") e "Ambiente no pipeline (opcional)" (mono; dica "Nome do ambiente como o pipeline o chama.").
- Campos do serviço: "Nome do serviço" (mono; dica "Por exemplo, ui ou server. Não pode repetir no projeto."), "Repositório (opcional)" (mono; dica "Por exemplo, acme/atlas-ui.") e "Branch base" (mono, começa em `main`; dica "Branch em que o serviço fica quando o ambiente está livre.").
- Campos de dado sem correção, maiúscula automática nem autocompletar. O nome é guardado como digitado.
- Erros abaixo da dica: "Informe o nome do ambiente.", "Informe o nome do serviço.", "Informe a branch base.", "Escolha o tipo." e demais mensagens do schema. Nome repetido ("Já existe um ambiente com este nome." / "Já existe um serviço com este nome.") só no campo, sem faixa. Foco no primeiro campo com erro.
- Abrir: foco no campo de nome. Editar abre preenchido; o título do ambiente mantém o nome salvo enquanto se digita.
- Enviando: só o botão principal fica desativado; a linha `role="status"` fica no rodapé. Dois envios no mesmo instante mandam um pedido só. Fechar não cancela o pedido.
- Falha geral: `Banner` laranja no fim do corpo, com a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). O digitado fica. Em 404 (outra pessoa arquivou ou removeu), a lista é atualizada atrás e o botão principal continua desativado.
- Limite conhecido (pendência do PR #10): se o modal for fechado durante o envio e o pedido falhar, nada avisa.

### Arquivar ambiente e remover serviço
| | Arquivar ambiente | Remover serviço |
|---|---|---|
| Título | Arquivar + `EnvName md` | Remover serviço |
| Corpo | "Arquivar o ambiente **:nome**?" (`EnvName inline`) · lista: "Ele sai das listas e do board de toda a equipe." / "Os eventos dele continuam no histórico." / "O nome fica livre para um novo ambiente." / "Não dá para desfazer pelo app." | "Remover o serviço **:nome** do projeto?" (nome em mono) · caixa de aviso: "As branches registradas deste serviço são apagadas em todos os ambientes. Não dá para desfazer." |
| Botões | `Arquivar ambiente` (laranja, `Archive`), Cancelar | `Remover serviço` (laranja, `Trash2`), Cancelar |
| Enviando | "Arquivando o ambiente…" | "Removendo o serviço…" |
| Faixa de erro | "Não foi possível arquivar o ambiente" | "Não foi possível remover o serviço" |

- Abrir: foco em "Fechar". Seguem as regras das confirmações de Membros (envio único; foco em "Cancelar" durante o envio; falha de rede permite tentar de novo).
- Recusa por reserva ou bloqueio aberto: o modal fica aberto, a faixa mostra a explicação da API, o botão principal volta a ficar ativo e a linha continua na lista. O texto do artboard é um exemplo: a mensagem final vem das histórias 09 e 10.
- Já arquivado ou já removido (404): a faixa mostra "Ambiente não encontrado." ou "Serviço não encontrado.", a lista é atualizada atrás e o botão principal continua desativado. O modal mantém o nome de quando abriu.

### Painel "Regras" (quatro seções, fase 2, histórias 29 e 26)
Quatro caixas (`Panel` com `h2`), nesta ordem, cada uma com o seu formulário e o seu salvar. A ordem das duas primeiras é a da dependência: a liberação por status precisa da chave do projeto salva.

| Seção (`h2`) | O que tem | Botão | Enviando | Salvo | Falha geral |
|---|---|---|---|---|---|
| "Projeto no gerenciador" | campo "Chave do projeto no gerenciador de tarefas" (mono; dica "Os status vêm deste projeto no gerenciador de tarefas. Exemplo: ACME") | "Salvar chave" | "Salvando a chave…" | "Chave salva." | "Não foi possível salvar a chave" |
| "Liberação automática" | os dois interruptores e os status | "Salvar liberação" | "Salvando a liberação…" | "Liberação salva." | "Não foi possível salvar a liberação" |
| "Automações" | os três interruptores (ver "Painel Regras: automações") | "Salvar automações" | "Salvando as automações…" | "Automações salvas." | "Não foi possível salvar as automações" |
| "Branches e reserva" | chave "Validar consistência de branch entre os serviços"; campo "Padrão do código do ticket na branch" (mono; dica "Usado para achar o ticket quando as branches têm nomes diferentes"); `Select` "Prazo padrão da reserva" (largura máx. 260; "4 horas", "24 horas", "3 dias", "Até liberar") | "Salvar" (nome acessível "Salvar branches e reserva") | "Salvando as regras…" | "Regras salvas." | "Não foi possível salvar as regras" |

- **Botões:** `> Salvar…` (accent) e "Descartar" (ghost). O nome acessível do "Descartar" diz a seção: "Descartar chave", "Descartar liberação", "Descartar automações", "Descartar branches e reserva".
- **Cada seção envia só o que é dela:** o pedido leva as regras salvas com os campos da seção por cima. O que está digitado em outra seção não é enviado nem perdido.
- **Sem alteração:** os dois botões desativados só por `aria-disabled` (não perdem o foco) e ignoram acionamentos; Enter no campo não envia.
- **Alterado:** os dois ativos. Voltar à mão ao valor salvo desativa de novo. "Descartar" volta ao salvo, limpa erros e faixa, e o foco fica no botão.
- **Salvando:** os botões de todas as seções ficam desativados (um envio por vez); a linha de situação aparece só na seção que envia. Os campos continuam editáveis; o que for alterado durante o envio fica como alteração não salva.
- **Salvo:** a confirmação da seção com `Check` em `livre`; o foco fica onde estava; a linha some na próxima alteração ou envio.
- **Erro no campo:** abaixo da dica, com o foco no campo: "Informe o padrão do ticket.", "O padrão pode ter no máximo 100 caracteres.", "Este padrão é inválido ou não é suportado.", "Este padrão é complexo demais. Simplifique.". Erro do prazo ("Escolha o prazo.") abaixo do `Select`. Apagar a chave com a liberação por status salva como ligada é recusado no campo da chave.
- **Falha geral:** `Banner` laranja acima dos botões da seção, com a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). Um erro num campo de outra seção também aparece aqui. O digitado fica; os botões voltam a ficar ativos.
- **Outra pessoa alterou:** 409 mostra "Outra pessoa alterou as regras", com "Recarregar", na seção que enviou. Depois de salvar uma seção, as outras que estiverem alteradas só passam à versão nova se os campos delas não mudaram no servidor.
- Uma atualização em segundo plano só muda a seção sem alteração.
- **Sair com alteração não salva** (navegação 02), em qualquer seção: um link para outra página (o menu lateral, o seletor de projeto) abre o aviso "Descartar alterações?", com "O que você alterou nas regras ainda não foi salvo e será perdido.". "Continuar editando" (foco inicial; Esc e scrim fazem o mesmo) fica na página, com o digitado, e o foco volta a quem o tinha (ou ao `h1`, se vinha do painel do menu recolhido). "Descartar" segue para a página escolhida, com o foco como se não houvesse aviso (no subitem; no `h1`, vindo do menu recolhido). Durante o envio, "Descartar" fica desativado (`aria-disabled`); se a gravação terminar com o aviso aberto, a saída segue sozinha. Sem alteração, nada pergunta. Recarregar ou fechar a aba não pergunta.
- **Carregando e falha ao carregar:** uma caixa só, com o esqueleto ou a faixa (ver "Estados por painel"); as quatro caixas aparecem com as regras carregadas.

### Painel "Regras": automações (fase 2, história 26)
Texto de abertura: "Ligadas por padrão. Desligar não desfaz o que já foi preenchido." Três chaves (`Switch`), todas ligadas em projeto novo, cada uma com a dica logo abaixo e ligada a ela por `aria-describedby`:

| Chave | Dica |
|---|---|
| "Deploy marca o ambiente livre como em uso" | sem dica |
| "Preencher o ticket pela branch do deploy" | "Só em ambiente que não está livre e ainda sem ticket. Vale no deploy, no “Usar” e no fim de uma reserva." |
| "Dev acompanha o responsável do ticket" | "Desligado, o responsável aparece ao lado do Dev, com Restaurar." |

- Desligar vale do próximo deploy ou da próxima consulta em diante; religar não reprocessa o passado.
- Só admin altera. Membro vê as três desativadas, sem os botões.
- No modal do ambiente nada muda de forma: com o Dev desligado, o responsável diferente do Dev aparece no bloco de detectado que já existe, com "Restaurar" (também com o Dev vazio).
- Telas: `App-Config-Regras-Automacoes` (uma chave desligada e em foco) e `-Automacoes-Somente-Leitura` (membro).

### Painel "Regras": liberação automática (fase 2, histórias 12 e 29)
Texto de abertura: desligada por padrão; só libera ambiente **em uso**; reservado e bloqueado ficam como estão; na dúvida nada é liberado; toda liberação vai para o Histórico.
- **"Liberar quando o ticket mudar de status"** (chave). **Desativada** (`aria-disabled`, continua no Tab, com o motivo em `aria-describedby` logo abaixo) sem chave salva ("Salve a chave do projeto em “Projeto no gerenciador” para ligar.") ou sem conexão de tarefas ("Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.", que vence quando faltam as duas). Chave só digitada na primeira seção não libera. Ligada e salva, pode sempre ser desligada.
  - Ligada, abre um bloco recuado (borda à esquerda) com o grupo **"Status que liberam"**: chips de múltipla escolha (`role="checkbox"`, `h-11`, mono, marcados com `Check` e cor `livre`), um por status da plataforma, na ordem dela. Os nomes são exatos, sem traduzir.
  - **Status escolhido que a plataforma não tem mais** (renomeado ou removido): chip laranja com "não encontrado" e uma linha `role="status"` com o nome: "Um status escolhido não existe mais na plataforma: X. Ele não libera nada até você escolher outro e salvar." Desmarcá-lo o remove.
  - **Carregando a lista:** três esqueletos de chip e "Carregando os status…".
  - **Lista indisponível:** linha laranja "Não foi possível listar os status agora. Nada é liberado por status enquanto a lista não vier." e o botão "Tentar de novo".
  - **Sem conexão de tarefas ou sem chave** (ligada de antes): o motivo no lugar dos chips.
  - A lista é a da chave salva (o servidor a busca pela chave gravada).
- **"Liberar quando o PR/MR for mesclado"** (chave), com a dica: libera quando o pull request (ou merge request) de todos os serviços fora da branch base foi mesclado na base, depois de o ambiente ficar em uso; sem PR ou em dúvida, não libera.
- Erros do servidor (ligar sem status, chave fora do formato) aparecem no campo e levam o foco a ele.
- **Só admin altera as regras** (decisão de 2026-12-10, a liberação age sobre ambientes de outras pessoas). Membro vê as seções com tudo desativado, sem os botões e sem o motivo, os status escolhidos como chips marcados (a lista da plataforma é só do admin) e, uma vez, abaixo das caixas, "Só administradores alteram as regras. Você pode ver como estão.".
- Telas: `App-Config-Regras-Liberacao` (ligada, com um status não encontrado) e `-Liberacao-Desligada` (sem chave salva), já em três caixas. As demais `App-Config-Regras-*` mostram os estados de antes da história 29, numa caixa só: valem os textos e os estados, não a divisão.

### Estados por painel
Cada painel tem a própria consulta; um não espera o outro. A caixa e o `h2` aparecem sempre.

| Painel | Carregando (texto para leitor de tela) | Falha sem dados | Falha ao atualizar |
|---|---|---|---|
| Ambientes | "Carregando ambientes" | "Não foi possível carregar os ambientes" | "Não foi possível atualizar os ambientes" |
| Serviços | "Carregando serviços" | "Não foi possível carregar os serviços" | "Não foi possível atualizar os serviços" |
| Regras | "Carregando regras" | "Não foi possível carregar as regras" | "Não foi possível atualizar as regras" |

- Carregando: esqueleto dentro do painel, `role="status"`, `aria-busy="true"`. Sem botões de ação.
- Falhas: `Banner` laranja no topo do corpo do painel, com "Tentar de novo". Sem dados: "Confira sua conexão e tente de novo."; com dados: "Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.", e o painel continua utilizável.
- 404 do projeto: a lista de projetos é atualizada e a tela passa a "Projeto não encontrado".

### Destino do foco
| Momento | Foco |
|---|---|
| abrir a página | como nas demais páginas da casca |
| criar ou editar com sucesso | o botão que abriu ("Novo ambiente", "Novo serviço" ou o "Editar" da linha, o mesmo elemento mesmo que a linha mude de lugar) |
| fechar modal por X, Esc, clique fora ou "Cancelar" | o botão que abriu |
| erro de validação ou nome repetido | primeiro campo com erro |
| enviando num modal, com o foco no botão principal | "Cancelar", onde fica se houver falha |
| arquivar com sucesso | `h2` "Ambientes" |
| remover com sucesso | `h2` "Serviços" |
| o botão que abriu sumiu (404) | `h2` do painel |
| subir ou descer (durante, sucesso e falha) | o mesmo botão, que acompanha a linha, mesmo desativado na ponta |
| a linha movida sumiu da lista atualizada | `h2` "Serviços" |
| Salvar ou Descartar | o próprio botão (com erro de campo, o campo) |
| "Tentar de novo": durante a tentativa e se ela falhar | o próprio botão |
| "Tentar de novo" com sucesso | `h2` do painel |

O foco nunca termina no `body`. Os `h2` de Ambientes, Serviços e Regras têm `tabIndex={-1}`.

### Teclado e telas estreitas
- Ordem do Tab, depois da casca: "Renomear", "Arquivar", ações dos ambientes de cima para baixo, "Novo ambiente", ações dos serviços (subir, descer, Editar, Remover), "Novo serviço"; nas Regras, seção a seção: chave, "Salvar chave", "Descartar"; os interruptores e os status da liberação, "Salvar liberação", "Descartar"; as três automações, "Salvar automações", "Descartar"; consistência, padrão, prazo, "Salvar", "Descartar".
- Colunas conforme a largura do **painel**, não da janela: ambientes a partir de 672px, serviços a partir de 768px. Abaixo disso, cada linha empilha nome, valores com rótulo e ações. Textos longos quebram (nunca cortam). Sem rolagem horizontal em 375px e 320px, nem dentro do painel.

## Board e modal do ambiente (fase 1)

Rotas `/p/:projeto` (board) e `/p/:projeto/ambientes/:ambiente` (board montado, com o modal do ambiente por cima), dentro da casca. Componentes: ver COMPONENTS.md > "EnvCard", "EnvColumn", "StatusLine" e "Modal do ambiente". Vale sobre o que as outras seções dizem do board e do modal. O modal substituiu o modal (chore 15): as telas `App-Ambiente*` valem para o layout, e as `App-Drawer*` seguem como referência dos textos e dos estados. Nesta fase não há busca, indicador de sync, "Ver conexões", importação da plataforma, Pull request, "build ok" nem subtítulos do gerenciador de tarefas. As ações de status (Reservar, Liberar, Bloquear, Desbloquear) chegam nas histórias seguintes: o card não tem botão de ação e não existe a frase "Reserve para começar".

### Artboards
| Situação | Tela |
|---|---|
| board nos quatro status, com divergência | `App-Board` |
| coluna destacada e card com foco | `App-Board-Destaque` |
| variações dos cards (vazios, validação desligada, sem pessoas, textos longos, vários divergentes) | `App-Board-Variacoes` |
| atualizando a pedido | `App-Board-Atualizando` |
| carregando; falha sem dados; falha ao atualizar | `App-Board-Carregando`, `-Erro`, `-Atualizacao-Falha` |
| vazio | `App-Board-Vazio` |
| novo ambiente pelo board | `App-Board-Novo-Ambiente` (erro, enviando e falha: os artboards `App-Config-Ambiente-*`) |
| ambiente não encontrado | `App-Board-Ambiente-Nao-Encontrado` |
| limite de 50 ambientes, logo após criar o 50º (foco no "Novo") | `App-Board-Limite` |
| limite recusado pela API no modal | `App-Board-Limite-Recusa` |
| modal em uso; livre; reservado; bloqueado; com divergência | `App-Ambiente`, `-Livre`, `-Reservado`, `-Bloqueado`, `-Divergencia` |
| campo com foco; aberto; enviando; erro; disputa | `App-Ambiente-Campo-Foco`, `-Aberto`, `-Enviando`, `-Erro`, `-Disputa` |
| menu do status (livre e em uso; reservado; bloqueado; recusa sem Dev) | `App-Ambiente-Status-Menu`, `-Menu-Reservado`, `-Menu-Bloqueado`, `-Sem-Dev` |
| ticket com a busca aberta; ticket ligado | `App-Ambiente-Ticket-Busca`, `-Ligado` |
| branch e data de um serviço abertas | `App-Ambiente-Servico-Branch`, `-Data` |
| deploy em ambiente reservado (aviso, enviando, falha) | `App-Ambiente-Reservado-Deploy` |
| em uso; livre com campos vazios; reservado; bloqueado com reserva por baixo | `App-Drawer`, `-Livre`, `-Reservado`, `-Bloqueado` |
| modal com divergência e serviço sem branch | `App-Drawer-Divergencia` |
| card e modal com deploy em outro ticket; sem ticket e tickets diferentes | `App-Drawer-Ticket-Deploy`, `-Ticket-Varios` |
| modal com validação desligada; projeto sem serviços | `App-Drawer-Validacao-Desligada`, `-Sem-Servicos` |
| modal com falha ao atualizar; textos longos | `App-Drawer-Atualizacao-Falha`, `-Longos` |

As telas `App-Drawer*` são anteriores ao modal: valem os textos e os estados, não a moldura. Em 375px, as colunas dos campos empilham e os botões ocupam a linha toda. As `App-Drawer-Editar*` são do formulário, que a história 30 da fase 2 removeu: ficam só como registro.

`App-Projeto-Board` (marcador) saiu das rotas. `App-Reservar`, `App-Liberar` e `App-Bloquear` são referência das histórias seguintes. Datas, nomes e tickets das telas são fictícios.

### Cabeçalho e linha de status
- `PageHeader`: `~/projetos/:projeto` e `h1` "Board". O `h1` aparece em todos os estados.
- Linha de status: `env status --project=:projeto` (`$` decorativo), quatro tokens e o botão atualizar à direita.
- Tokens: "N livre", "N reservado", "N em uso", "N bloqueado" (rótulo de `STATUS_LABEL`, minúsculo só pela classe; sem plural). São botões com `aria-pressed`, num `role="group"` "Destacar coluna por status"; o nome é o texto visível e o `title` é "Destacar coluna". Pressionado: fundo, borda e `Check` no lugar do ponto.
- Um token por vez. Clicar liga o destaque e grava `?destaque=`; clicar de novo limpa. Valor desconhecido não destaca nada. O foco fica no token.
- Destaque: a coluna escolhida ganha borda contínua na cor do status (2px no total) e linha de 2px sob o cabeçalho; as outras ficam com **88% de opacidade** e borda `line-subtle`. Não usar menos: a 85% o texto `fg-muted` do card cai para 4.32:1 (a 88%, 4.54:1).
- Se a coluna destacada estiver fora da área visível (ao clicar no token ou abrir com `?destaque`), a caixa das colunas rola na horizontal até ela, sem mover o foco nem a página.
- Botão atualizar: `IconButton` com `RefreshCw`, nome e `title` "Atualizar o board". Durante qualquer busca: `aria-disabled="true"`, ícone girando (parado com `prefers-reduced-motion`) e novos acionamentos ignorados.
- Linha `role="status"` ao lado do botão, sempre presente. Só na atualização pedida pela pessoa: "Atualizando o board…" e, no sucesso, "Board atualizado." (só para leitor de tela); na falha fica vazia (a faixa avisa). A atualização automática (30 s e ao focar a aba) não anuncia nada (única exceção: o board chegar ao limite, ver "Limite de ambientes no board").
- **Admin (fase 2, história 28):** o botão confere nas plataformas os PRs mesclados, os deploys e os tickets antes de buscar o board; o ícone gira durante os dois. Membro só busca o board.
  - **Liberou** (`App-Board-Liberado`): a linha diz ":nome liberado.", ":a e :b liberados." ou ":a, :b e :c liberados." (nomes em `EnvName inline`), visível até o próximo clique ou a saída do board.
  - **Leitura que falhou** (`App-Board-Leitura-Falhou`): `Banner` laranja abaixo da linha, "Nem tudo foi conferido" / "Não foi possível conferir :lista. Na dúvida, nada é liberado. Tente de novo em instantes.", com "os PRs mesclados", "os deploys" e "os tickets".
  - **Pedido que falhou:** `Banner` laranja "Não foi possível conferir as leituras" com a mensagem da API; o board é buscado assim mesmo.

### Colunas e cards
- Colunas, nesta ordem: "Livres", "Reservados", "Em uso", "Bloqueados" (nomes dos `h2`; colchetes decorativos). Cards na ordem da API (nome). Coluna sem ambientes mostra só o cabeçalho (contagem 0) e "Novo".
- "+ Novo" no fim de cada coluna: ícone `Plus` e o texto "Novo". Nomes acessíveis "Novo ambiente (coluna Livres)", "Novo ambiente (coluna Reservados)", "Novo ambiente (coluna Em uso)" e "Novo ambiente (coluna Bloqueados)". Todos abrem o mesmo modal "Novo ambiente" das Configurações; o ambiente criado nasce livre, em qualquer botão. No limite, ficam desativados (ver "Limite de ambientes no board").
- Campos do card, nesta ordem:

| Campo | Mostra | Vazio |
|---|---|---|
| Status | "Livre", "Reservado", "Em uso" ou "Bloqueado"; só reservado acrescenta "· há 3 horas" (`tempoRelativo` de `statusSince`) | sempre há |
| Ticket | título (mono 700) "·" chave (mono); só um deles, se faltar o outro | "—" em reservado e em uso; em livre e bloqueado a linha some |
| Branch | branch do `mainServiceId`, uma linha com reticências e `title` | "—" |
| Deploy | `tempoRelativo` de `lastDeployAt`, em `<time>` com `title` de `dataHora` | "—" |
| Serviços | resumo de consistência | a linha some se `consistency` for `null` (validação desligada, sem branch ou sem serviços) |

- "—" é sempre `aria-hidden`, com "Não informado" para leitor de tela.
- Depois dos campos, nesta ordem: frase de divergência, caixa do bloqueio (só status bloqueado: **descrição**, com "!" decorativo e "Bloqueio:" para leitor de tela; sem o motivo) e pessoas (Dev e QA preenchidos, em qualquer status; sem nenhum, o bloco some).
- Textos longos quebram (nome, título, descrição, pessoas); só a branch corta. O modal mostra tudo inteiro.

### Limite de ambientes no board
Um projeto tem no máximo 50 ambientes ativos; os arquivados não contam (o board só traz os ativos). Vale com 50 ou mais na resposta do board, mesmo desatualizada.

- **Frase:** "Um projeto pode ter no máximo 50 ambientes.", uma vez só, com `Info`, entre a linha de status e as colunas, fora da caixa que rola (visível em 375px sem rolar na horizontal). Não se repete nas colunas.
- **Os quatro "Novo":** continuam no lugar e na ordem do Tab, com `aria-disabled="true"` (nunca `disabled`). Texto visível "Novo · limite de 50", borda tracejada `line`, sem hover, cursor de bloqueado. Só no limite, o nome acessível passa a "Novo · limite de 50 ambientes (coluna :título)", para conter o texto visível (WCAG 2.5.3); a descrição é a frase (`aria-describedby`). Clique, Enter e Espaço são ignorados: nada abre e o anúncio de criação não é apagado.
- **Anúncio do limite:** a própria frase fica numa linha `role="status"` que existe sempre que há colunas, vazia abaixo do limite (sem ocupar espaço). Quando o board chega a 50, o leitor de tela a ouve uma vez, depois do anúncio de criação, seja qual for a causa. Abrir a página já no limite não depende de anúncio: a frase está na tela e descreve os botões.
- **Criar o 50º:** o modal fecha e o foco volta ao "Novo" que abriu. Quando o board atualizado chega, o mesmo botão passa a desativado sem perder o foco.
- **Limite atingido com o modal aberto** (outra pessoa criou): o modal continua aberto, com o digitado e o botão principal ativo. Ao enviar, a API recusa e a faixa do modal mostra "Não foi possível criar o ambiente" com a frase; nada é anunciado como criado. Fechar devolve o foco ao "Novo" que abriu, já desativado.
- **Board ainda desatualizado** (a API recusa e os botões seguem ativos): vale a faixa do modal; os botões mudam na próxima atualização.
- **Liberar:** quando um ambiente é arquivado, a atualização seguinte reativa os botões e esvazia a linha, sem anúncio. O foco fica onde estava.
- **Outros estados:** carregando, falha sem dados e vazio não têm "Novo" (e o vazio não pode estar no limite); o modal não tem "Novo". Com falha ao atualizar, vale o último dado carregado.

### Anúncio do ambiente criado
- Linha `role="status"` só para leitor de tela (`sr-only`), presente em todos os estados do board, vazia no começo. Não há mensagem visível: o card novo aparece em "Livres".
- No sucesso pelo "Novo" do board: ":nome criado em Livres." (nome devolvido pela API, em `EnvName inline`), qualquer que seja a coluna do botão, inclusive se o modal foi fechado durante o envio.
- Abrir um "Novo" esvazia a linha; ela também não sobrevive à saída do board nem à troca de projeto. Falha ou recusa não anuncia nada aqui (a faixa do modal avisa).
- O foco segue a tabela abaixo; o anúncio não o move. Criar pelas Configurações não usa esta linha.

### Textos de consistência
Nomes de serviço e branches em mono, como gravados. A referência é a branch do `mainServiceId`; nunca dizer "branch da feature".

| Onde | Divergentes | Texto |
|---|---|---|
| resumo (card e modal) | 0 | ":alinhados/:total alinhados" (com um só serviço, "1/1 alinhado"), `Check` verde |
| resumo (card e modal) | 1 | ":alinhados/:total · :a diverge", `TriangleAlert` laranja |
| resumo no card | 2 | ":alinhados/:total · :a e :b divergem" |
| resumo no card | 3 ou mais | ":alinhados/:total · :a e mais :n divergem" |
| resumo no modal | 2 ou mais | todos os nomes: ":alinhados/:total · :a, :b e :c divergem" |
| frase (card e modal) | 1 | "O serviço :a está em :branchDeA e não combina com :referência." |
| frase no card | 2 ou 3 | "Os serviços :a e :b não combinam com :referência." / "Os serviços :a, :b e :c não combinam com :referência." |
| frase no card | 4 ou mais | "Os serviços :a, :b, :c e mais :n não combinam com :referência." |
| frase no modal | 2 ou mais | todos os nomes, no formato "Os serviços :a, :b e :c não combinam com :referência." |

### Estados do board
- **Carregando:** cabeçalho real, a linha de comando com "Carregando ambientes…" (sem tokens, sem botão atualizar), as quatro colunas com contagem "–" e cards em esqueleto (2, 1, 2, 1), sem "Novo". Caixa `role="status"`, `aria-busy="true"`, com "Carregando ambientes" para leitor de tela (o texto visível é `aria-hidden`). A caixa das colunas é focável (`tabIndex={0}`, `role="group"`, "Colunas do board"), porque não tem outro conteúdo focável para rolar.
- **Falha sem dados:** só cabeçalho e `Banner` laranja "Não foi possível carregar o board" / "Confira sua conexão e tente de novo.", com "Tentar de novo". O texto não muda durante a nova tentativa.
- **Falha ao atualizar:** `Banner` laranja abaixo do cabeçalho, "Não foi possível atualizar o board" / "Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.", com "Tentar de novo". O resto continua, inclusive no vazio.
- **Vazio** (nenhum ambiente ativo): sem linha de status nem colunas. Painel `env list --project=:projeto`, `h2` "Nenhum ambiente ainda", "Cadastre os ambientes de homologação do projeto :nome nas Configurações. Eles entram no board como livres." e o link `> Criar ambiente` (accent), para `/p/:projeto/configuracoes/ambientes`.
- **Ambiente não encontrado** (endereço de ambiente que não está na lista, depois de uma busca que deu certo, inclusive o que some com o modal aberto; se a busca falha, o endereço permanece e vale a faixa de falha): volta ao board (`replace`) com `Banner` laranja abaixo do cabeçalho (e abaixo da faixa de falha, se houver), "Ambiente não encontrado" / "O endereço pode estar errado, ou o ambiente foi arquivado.", com "Fechar aviso" (ghost, 44). O aviso some ao fechar, ao abrir um ambiente ou ao sair do board.

### Modal do ambiente
- Abre pelo card ou pelo endereço. Enquanto o board não tem dados, valem o carregando e a falha do board. Fecha por X ("Fechar"), Esc, scrim e voltar do navegador; fechar mantém o `?destaque`. No menu lateral, "Board" continua como página atual.
- Nome do diálogo: "Ambiente :nome". Topo: caminho em texto (`:projeto › Board › :nome`), "Copiar link do ambiente" e "Fechar". O link copiado é o endereço completo do ambiente, sem `?acao` nem `?destaque`; o aviso é "Link copiado" ou "Não foi possível copiar o link.", e some sozinho.
- Corpo, na ordem de leitura: `EnvName lg` e `Tag` do tipo; status ("Status: :status", o rótulo só para leitor de tela); faixa de falha ao atualizar (a mesma do board; a de trás fica sob o scrim); ações; aviso de bloqueio, aviso de divergência, aviso de ticket (fase 2, história 19); "Ligado a" e "Serviços"; "Detalhes" e a nota "Campos editados à mão ficam marcados como Manual e os deploys não os sobrescrevem.". A partir de 1024px, status, "Detalhes" e a nota ficam na coluna lateral.
- Aviso de bloqueio (status bloqueado): `Lock`, "Ambiente bloqueado", a descrição e "Não faça deploy neste ambiente até o desbloqueio.".
- Aviso de divergência: `TriangleAlert`, "Serviços divergentes" e a frase. Os dois avisos não são `role="alert"`.
- **Ligado a**, com a origem em `Tag` ao lado de cada dado preenchido (vazio não tem origem):

| Linha | Quando | Conteúdo | Origem |
|---|---|---|---|
| Ticket | sempre | título (mono 700) "·" chave (mono), ou "Adicionar ticket" | a do ticket |
| Status do ticket | sempre | texto em mono, ou "Adicionar status" ("—" se o ticket é ligado) | a do ticket |
| Branch | sempre | branch de referência, inteira, ou "—" | a do serviço de referência |
| Nota da reserva | a reserva tem nota | a nota | Manual |
| Motivo | há bloqueio | motivo | Manual |

- **Serviços:** resumo à direita do título e tabela (nome "Serviços do ambiente") com "Serviço", "Branch" (origem embaixo), "Deploy" (`tempoRelativo`) e "Situação". A coluna diz "Alinhado" (`Check` verde) ou "Diverge" (`TriangleAlert` laranja, linha com fundo `bloqueado/7`); sem branch, "Sem branch". A partir de 1024px o texto aparece ao lado do ícone; antes, fica para o leitor de tela (e no `title`), e o "sem branch" mostra "—". O cabeçalho "Situação" segue a mesma regra. Com `consistency` `null`, a coluna e o resumo somem. Projeto sem serviços: "Nenhum serviço cadastrado. Cadastre os serviços nas Configurações.", sem tabela nem resumo. Desde a história 10 da fase 2, a célula da branch também traz o deploy detectado e "Restaurar" quando o valor manual diverge dele (seção "Deploy detectado e Restaurar"). Sem branch, a célula diz "Adicionar branch" e a data, "—"; com branch e sem data, a data diz "Adicionar data".
- **Detalhes** (lista de termos, nesta ordem):

| Linha | Quando | Conteúdo | Origem |
|---|---|---|---|
| Dev | sempre | avatar e nome, ou "Adicionar Dev" | a da pessoa |
| QA | sempre | avatar e nome, ou "Adicionar QA" | a da pessoa |
| Reservado por | há reserva | avatar e nome | Manual |
| Expira | há reserva | `dataHora`, ou "até liberar" | Manual |
| Bloqueado por | há bloqueio | avatar e nome | Manual |
| Previsão | há bloqueio | `dataHora`, ou "—" | Manual |
| Desde | sempre | `dataHora` de `statusSince` | — |
| Último deploy | sempre | `tempoRelativo` de `lastDeployAt`, em `<time>`, ou "—" | — |

  Na linha do Dev, o bloco do detectado e "Restaurar" aparecem quando o nome manual diverge do responsável (seção "Dev detectado e Restaurar").

### Editar no modal do ambiente (fase 2, história 30)
Não há botão "Editar" nem formulário: cada dado é um campo que se edita onde está (ADR 0016). Componentes: COMPONENTS.md > "Campos editáveis do ambiente". Endereço antigo com `?acao=editar` só abre o modal.

**O que se edita.** Ticket (chave e título, num editor só), status do ticket (só sem ligação com o gerenciador; ligado, é texto com "Vem do gerenciador de tarefas."), Dev, QA, a branch e a data de deploy de cada serviço, e o uso (pelo status). A linha "Branch" de "Ligado a", a nota da reserva e o motivo e a previsão do bloqueio são só leitura. Sem branch, a data não se edita. Vazio também abre. Apagar o ticket (chave e título) apaga o status junto.

**Valor fechado.** É um botão com nome "Editar :campo: :valor" (o valor que se vê faz parte do nome). Alvo de 44px. Com cursor, fundo e borda no hover; no toque, e abaixo de `md`, o valor fica sublinhado com traço. O clique ou Enter troca o valor pelo editor, com o foco no controle (texto selecionado).

**Sem valor** (chore 26). O botão diz o que dá para fazer, em `fg-muted`, com o mesmo alvo, hover e sublinhado: "Adicionar ticket", "Adicionar status", "Adicionar Dev", "Adicionar QA", "Adicionar branch" e "Adicionar data". O nome é o texto visível, sem o "Editar :campo:", e completado só para o leitor de tela onde o texto se repete ou é curto: "Adicionar status do ticket", "Adicionar branch de :serviço", "Adicionar data de deploy de :serviço". O "—" fica para o que não se edita no modal.

**Salvar e desfazer, sem botões:**
- Enter, escolher numa lista ou sair do campo salvam. No editor do ticket, passar da chave ao título não é sair.
- Esc desfaz. Com uma lista de sugestões aberta, o primeiro Esc fecha só a lista; o seguinte cancela o campo; o terceiro fecha o modal.
- Valor igual ao de antes não envia nada.
- Enviando: "Salvando…" abaixo do campo, controle só de leitura, e a linha só para leitor de tela diz "Salvando o ambiente…"; ao terminar, "Ambiente salvo.".
- Salvar a branch sem informar a data grava o deploy como agora; apagar a branch limpa a data.

**Falha.** O editor fica aberto com o digitado, a mensagem em `role="alert"` e os botões "Tentar de novo" e "Descartar". Mensagens: a do campo (vinda de `shared` ou da API), "Não foi possível salvar. Confira sua conexão e tente de novo." e, para data com partes em branco, "Complete a data e a hora.".

**Disputa** (outra pessoa mudou o mesmo campo). Nada é gravado: caixa laranja, "Outra pessoa mudou este campo. Agora está X.", com "Salvar o meu" e "Manter o atual". Mudança em outro campo (um deploy durante a digitação, por exemplo) não atrapalha.

**Menu do status.** O status da lateral é um botão "Editar uso: :status", com seta. O menu "Uso" tem "Livre" e "Em uso", com o atual marcado. Em reservado ou bloqueado, antes das opções: "**Este ambiente está reservado.** Aqui você muda só o uso que fica por baixo da reserva; o status continua Reservado." (e o mesmo com "bloqueado" e "do bloqueio"). Recusa, abaixo do status: "Informe o Dev antes de marcar o ambiente em uso.". Passar a Livre não apaga ticket, Dev e QA.

**Ações e fechar com um campo aberto.** "Usar", "Está em uso", "Restaurar", "Reservar", "Liberar", "Bloquear" e fechar o modal (Esc, X, scrim) salvam antes o campo alterado, num clique só. Se o salvamento falha, ou há disputa, a ação não é feita, o modal não fecha e o foco vai ao campo. Não há aviso "Descartar alterações?" no modal. Limite conhecido: voltar no navegador ou recarregar com um campo aberto perde o digitado.

### Destino do foco
| Momento | Foco |
|---|---|
| abrir o modal | "Fechar" |
| abrir um campo | o controle do editor |
| Enter, escolha na lista, Esc, "Descartar" ou "Manter o atual" | o valor do campo |
| sair do campo | onde a pessoa foi |
| falha ou disputa | fica onde está; ao tentar fechar o modal ou agir, vai ao controle do campo |
| o botão que tinha o foco some (a ação mudou o status) | "Fechar" |
| Esc, X ou scrim, sem campo alterado ou depois de salvá-lo | fecha o modal: link do card |
| fechar o modal (inclusive aberto por link direto) | link do card do ambiente, onde ele estiver; sem card, `h1` "Board" |
| ambiente não encontrado ou que sumiu com o modal aberto | `h1` "Board" |
| "Fechar aviso" | `h1` "Board" |
| card focado muda de coluna numa atualização | o link do mesmo ambiente |
| elemento focado no board deixa de existir (ambiente arquivado, board que vira vazio, faixa que some) | `h1` "Board" |
| atualizar | o próprio botão |
| clicar num token | o próprio token |
| "Tentar de novo": durante a tentativa e se ela falhar | o próprio botão |
| "Tentar de novo" com sucesso, no board | `h1` "Board" |
| "Tentar de novo" com sucesso, no modal | "Fechar" |
| criar ambiente pelo board, ou fechar o modal | o "Novo" que abriu (mesmo que o limite o desative); se ele sumiu, `h1` "Board" |
| "Criar ambiente" (vazio) | `h1` "Ambientes" (subpágina `/configuracoes/ambientes`) |

O foco nunca termina no `body`.

### Teclado e telas estreitas
- Ordem do Tab, depois da casca: faixa ou aviso, tokens, atualizar e, coluna a coluna, os cards de cima para baixo e "Novo".
- Colunas com no mínimo 260px, rolando na horizontal dentro da própria caixa (também em 1280px com o menu aberto). A página não rola na horizontal. A linha de status quebra: comando, tokens, botão atualizar.
- Modal do ambiente: a partir de 1024px, duas colunas; abaixo, uma; abaixo de 768px, tela cheia e, em "Ligado a", o rótulo fica acima do valor. A tabela continua tabela, com colunas mais estreitas, e o texto quebra. O corpo é focável (`tabIndex={0}`, `role="group"`, "Detalhes do ambiente"), para rolar pelo teclado.

## Responsivo
- Corte entre tela estreita e larga em 768px: ver "Casca e projetos (fase 1)" > Larguras.
- ≥ 1320px de conteúdo: layout B. Abaixo: o conteúdo ocupa a largura disponível.
- Em tela estreita: menu lateral recolhido vira só o botão da nav; colunas rolam na horizontal; tabelas rolam em caixa própria; o modal do ambiente ocupa a tela toda.

## Testes de aceitação (resumo)
- Tab percorre: botão de menu → logo → seletor → busca → avatar → menu lateral → conteúdo; foco sempre visível.
- Clicar em qualquer ponto do card abre o modal do ambiente; clicar em "Reservar ambiente" abre o modal de reserva, não o do ambiente.
- Esc fecha os modais; foco volta ao card de origem.
- Alternar o menu lateral preserva a escolha ao recarregar.
- Nenhum texto de interface com contraste < 4.5:1; nenhum alvo < 44px.

## Conexões da equipe (fase 2, história 02)

Rota `/equipe/conexoes`, dentro da casca, sem projeto atual, aberta pelo grupo Equipe do menu lateral (item "Conexões", logo abaixo de "Membros"). `PageHeader` com `~/equipe/conexoes` e `h1` "Conexões". Tela de equipe: admin cria, edita e remove; membro vê a lista e o estado, sem ações.

A tela **não cita marca**: o tipo aparece como "Código" ou "Tarefas" e a plataforma pelo nome de exibição que a API devolve do registro de provedores (nos artboards, texto genérico). O token nunca aparece: depois de salvo, a linha mostra só "Token salvo".

### Artboards
| Estado | Artboard |
|---|---|
| admin, com conexões (estados: conectada, ainda não testada, token inválido) | `App-Conexoes` |
| membro comum (somente leitura) | `App-Conexoes-Somente-Leitura` |
| vazio, com "Nova conexão" | `App-Conexoes-Vazio` |
| carregando / falha sem dados | `App-Conexoes-Carregando`, `App-Conexoes-Erro` |
| nova conexão: formulário, erros no campo (nome repetido, endereço recusado), enviando, falha | `App-Conexao-Nova`, `-Nova-Erro`, `-Nova-Enviando`, `-Nova-Falha` |
| editar (token em branco mantém o salvo) | `App-Conexao-Editar` |
| remover | `App-Conexao-Remover` |

### Comportamento
- Estado da conexão sempre por texto + ponto de cor: "Conectada", "Ainda não testada", "Token inválido", "Sem acesso", "Limite atingido". O ponto leva `data-state`.
- "Testar" funciona nas plataformas com adaptador (a API informa `canTest`): enquanto testa, o botão diz "Testando…" e não aceita outro clique; o novo estado entra na linha e um aviso só para leitor de tela o anuncia. Se a plataforma não responde, a linha mostra o motivo (alerta) e mantém o estado anterior. Nas plataformas sem adaptador, continua desativado com a dica "em breve".
- Campos: tipo, plataforma (a lista vem da API), nome (único na equipe), endereço base opcional (só `https`) e token (campo de senha, nunca preenchido na edição).

## Projeto e serviço usam as conexões (fase 2, história 03)

| Tela | Artboard | O que muda |
|---|---|---|
| Painel "Projeto" | `App-Projeto-Conexoes` | Dois seletores (combobox): "Conexão de código" e "Conexão de tarefas", cada opção com nome da conexão e plataforma (do registro). "Nenhuma" é válida. Escolher **grava na hora** (as duas escolhas juntas; "Salvando as conexões…" e "Conexões salvas."). Só admin escolhe; membro vê o valor, com o seletor desativado. Sem conexões cadastradas, o seletor mostra "Nenhuma conexão cadastrada" e o link "Gerenciar conexões" |
| Modal de serviço | `App-Config-Servico-Repositorio` | "Caminho do repositório" (mono, até 200) e "Endereço do repositório" (opcional, `https`) no lugar do texto livre |
| Modal de serviço, sem conexão de código | `App-Config-Servico-Repositorio-Sem-Conexao` | Campos somente leitura (`readonly`, para o valor salvo não se perder) com a explicação e o caminho para escolher a conexão |
| Regras | `App-Config-Regras-Sugestao` | Com conexão de tarefas e padrão diferente do sugerido: linha com o padrão da plataforma e "Usar o padrão da plataforma" (preenche o campo; ainda é preciso salvar) |
| Remover conexão em uso | `App-Conexao-Remover-Em-Uso` | O modal de remoção mostra, depois de confirmar, o recado da API com os projetos que a usam; a conexão fica |

O nome da plataforma nunca é escrito na tela: vem do registro de provedores.

## Repositórios da conexão (fase 2, história 06)

Só reusa componentes e tokens existentes (`Select`, `Field`, aviso em texto com ícone).

| Tela | Artboard | O que muda |
|---|---|---|
| Serviço, com a lista | `App-Config-Servico-Repositorio-Lista` | Acima do caminho, o seletor "Escolher da conexão" (mono) com os repositórios da conexão de código. Escolher **preenche o caminho e o endereço**, que seguem editáveis; digitar à mão continua possível. O seletor nunca guarda a escolha: é um atalho |
| Serviço, lista indisponível | `App-Config-Servico-Repositorio-Lista-Falha` | Sem o seletor, uma nota "Não foi possível ler a lista da conexão agora. Digite o caminho do repositório." (plataforma fora do ar, token recusado, limite). Lista cortada em 500: "Há mais repositórios do que os listados…" |
| Painel de serviços | `App-Config-Servicos-Conferir` | Na linha do serviço, abaixo do caminho: ícone de alerta + "Fora da lista da conexão. Confira o caminho." Só aparece quando a plataforma listou **todos** os repositórios e o caminho salvo não está entre eles. Status nunca só por cor |

Sem conexão de código no projeto, nada disso aparece (os campos seguem só de leitura, como antes).

## Deploys (fase 2, história 05; chore 22)

Subpágina `…/deploys`, depois de "Regras" (até a chore 22 se chamava "Aviso do pipeline"; os artboards mantêm o nome `App-Config-Aviso*`). Só reusa tokens e componentes existentes (`Panel`, `Button`, `ChipRadioGroup`, `ConfirmModal`, `Tag`, `Banner`, `EmptyState` do painel). Os nomes das plataformas de pipeline (os rótulos dos chips e o texto dos trechos) vêm da API, nunca do front; os HTMLs de referência usam "Plataforma A a D" por causa da varredura de neutralidade.

**Três cards**, nesta ordem, cada um nomeado pelo próprio `h2`, como em Regras (não há caixa em volta deles):

1. **"Deploys recentes"**: a lista, a faixa, a paginação e a nota do board.
2. **"Como o pipeline se identifica"**: o parágrafo de abertura, o "Endereço", o `h3` "Token" (caixa do token novo, estado, botão ou nota do membro) e o `h3` "Repositórios autorizados".
3. **"Como configurar o pipeline"**: os trechos. Sem trechos, o card não aparece.

| Estado | Artboard | O que mostra |
|---|---|---|
| Com token | `App-Config-Aviso` | Os três cards; endereço (mono) e token (prefixo + "gerado em", "usado há"), botão "Gerar de novo" (laranja), 5 deploys por página |
| Sem token | `App-Config-Aviso-Vazio` | "Nenhum token gerado" e botão primário "Gerar token"; lista vazia com explicação; trechos continuam visíveis |
| Token novo | `App-Config-Aviso-Token-Novo` | Caixa "Token gerado. Copie agora." com o valor completo e "Copiar token"; some ao recarregar ou sair da tela |
| Membro | `App-Config-Aviso-Somente-Leitura` | Sem botão de gerar; nota "Só administradores geram o token. Você pode ver o endereço, os deploys e os trechos." |
| Trocar token | `App-Config-Aviso-Trocar` | `ConfirmModal`: o token atual deixa de valer na hora; pipelines com ele passam a receber 401 |
| Carregando e erro | os do painel (`PanelStates`) | Uma caixa só, sem os três cards, até os dados chegarem: esqueleto de linhas; faixa "Não foi possível carregar os deploys" com "Tentar de novo" |

- **Avisos:** cada linha tem ambiente e serviço como o pipeline os mandou (mono), a branch (mono), a hora relativa e duas `Tag`: "Ambiente ligado" ou "Ambiente sem correspondência"; "Serviço ligado" ou "Serviço sem correspondência". Status nunca só por cor: o texto da tag diz.
- **Trechos:** `ChipRadioGroup` "Plataforma do pipeline" escolhe o trecho; o bloco é `pre` focável com rolagem, e "Copiar trecho" avisa "Copiado." em região `status`. O trecho nunca contém o token.
- **Copiar token:** o valor aparece uma vez; "Copiar token" confirma com "Copiado.". O token não é guardado no navegador além do estado da tela.
- **Foco:** ao gerar, o foco vai para a caixa do token novo; ao confirmar a troca, o modal fecha e o foco segue para ela também; ao cancelar, volta ao botão "Gerar de novo".
- **375px:** tudo em coluna; endereço e token quebram linha; os trechos rolam na horizontal.

### Deploys recentes, por página (chore 11)

A lista tem consulta própria (`GET /projects/:project/deploy-observations?page=N`): a falha dela não derruba o resto da página. 5 por página, do mais novo ao mais antigo, com a `Pagination` (ver COMPONENTS.md). Estados em `App-Config-Aviso-Deploys`; a tela inteira, na primeira de várias páginas, em `App-Config-Aviso`.

| Estado | O que mostra |
|---|---|
| Carregando | esqueleto de 5 linhas ("Carregando deploys recentes") |
| Falha | faixa "Não foi possível carregar os deploys recentes" com "Tentar de novo"; se o total já era conhecido, a paginação continua, para voltar |
| Vazia | o texto de sempre, sem faixa nem paginação |
| Uma página | a lista e "Mostrando 1–2 de 2 deploys", sem paginação |
| Várias | lista, "Mostrando 6–10 de 47 deploys" (`role="status"`) e a paginação |
| Trocando | a página atual esmaecida (`aria-busy`) e os botões sem responder, até a outra chegar |

- **URL:** `?avisos=N` (nuqs, `history: 'replace'`); a primeira não aparece. Valor inválido vale a primeira; além do fim, a API responde a última e a URL é corrigida.
- **Foco:** fica no botão acionado; na ponta, passa ao número. Quando a faixa de falha some com o foco no "Tentar de novo", ele vai ao título "Deploys recentes".

### Repositórios autorizados (fase 4, história 02)

Seção do card "Como o pipeline se identifica", abaixo do token: o aviso **sem token**, pela identidade do job. Só reusa tokens e componentes existentes (`Tag`, `Button`, `ConfirmModal`, o campo de formulário, `CopyButton`). "Plataforma A" no lugar do nome real nos HTMLs.

| Estado | Artboard | O que mostra |
|---|---|---|
| Com repositórios | `App-Config-Aviso` | Texto explicativo, "Identificador do projeto" (mono) com "Copiar identificador", a lista e o formulário "Repositório" |
| Vazia | `App-Config-Aviso-Repositorios-Vazio` | "Nenhum repositório autorizado. Sem token, nenhum pipeline consegue avisar este projeto." e o formulário |
| Erro no campo | `App-Config-Aviso-Repositorios-Erro` | Campo com `aria-invalid` e a mensagem da API ("Este repositório já está autorizado neste projeto.", formato inválido ou limite de 10) |
| Remover | `App-Config-Aviso-Repositorios-Remover` | `ConfirmModal`: o repositório deixa de poder avisar na hora; pipelines passam a receber 401 |
| Indisponível | `App-Config-Aviso-Repositorios-Indisponivel` | Só o texto: o administrador do servidor precisa definir o endereço público da API; sem lista nem formulário (e o trecho sem segredo não aparece) |
| Membro | `App-Config-Aviso-Somente-Leitura` | Lista e identificador, sem formulário nem "Remover"; nota "Só administradores autorizam ou removem repositórios" |

- **Linha da lista:** nome como o admin digitou (mono), a plataforma, uma `Tag` (**"Confirmado"** depois do primeiro aviso válido, **"Aguardando o primeiro aviso"** antes) e "usado há …" ou "ainda não usado"; admin vê "Remover" (laranja, 44px, com `aria-label` citando o repositório).
- **Formulário:** campo "Repositório" com a dica "No formato dono/nome, por exemplo acme/atlas-api."; o seletor de plataforma só aparece quando há mais de uma. Erros do servidor aparecem no campo. O botão fica desativado enquanto envia (clique duplo envia uma vez).
- **Atalho "Escolher da conexão"** (fase 4, história 04): `Select` mono acima do campo, como no modal de serviço. Escolher preenche "Repositório" e não autoriza; o campo segue livre. Só aparece para admin, quando a conexão de código do projeto é da plataforma escolhida, não é instalação própria (sem endereço base) e há o que oferecer (o que já está autorizado não entra). Lista que não veio: "Não foi possível ler a lista da conexão agora. Digite o repositório."; lista incompleta: "Há mais repositórios do que os listados. Se não achar o seu, digite."
- **Trecho:** o seletor "Plataforma do pipeline" ganha "Plataforma A (sem segredo)", com `permissions: id-token: write` e o `project:` já preenchido.

#### Trecho mínimo e o projeto opcional (fase 4, história 03)

A seção ganha uma frase abaixo do texto explicativo: o primeiro aviso de cada repositório leva o identificador do projeto; depois de "Confirmado", ele pode sair do workflow, se o repositório está só neste projeto. O seletor de plataforma ganha **"Plataforma A (mínimo)"**, logo depois de "(sem segredo)": só `permissions`, a action e `environment` e `service`, com um comentário que diz quando vale (repositório "Confirmado", só neste projeto, e o .env oficial da action; senão, o trecho "sem segredo", com `url` e `project`). Só aparece com o modo sem token disponível (junto de "sem segredo").

| Estado | Artboard | O que mostra |
|---|---|---|
| Trecho mínimo | `App-Config-Aviso-Trecho-Minimo` | O seletor com "Plataforma A (mínimo)" marcado e o trecho |
- **Foco:** cancelar o modal devolve o foco ao "Remover" que o abriu; remover leva o foco ao título da seção.
- **375px:** tudo em coluna; o identificador quebra linha.

## Leituras das conexões (fase 2, histórias 07 e 24)

Subpágina `…/leituras`. Desde a história 24 o painel (antes "Leitura do código") tem **duas abas**, **Código** (deploys, história 07) e **Tarefas** (tickets, história 24), com o `Tabs` (ver COMPONENTS.md). Só reusa tokens e componentes existentes (`Panel`, `Tabs`, `Button`, `Tag`, `Banner`, `Skeleton`, `RetryButton`). O `h1` da subpágina é "Leituras das conexões" e nomeia o card; a lista de abas se chama "Leituras".

- **Aba na URL:** `?leitura=codigo|tarefas` (nuqs). Sem o parâmetro, ou com valor desconhecido, abre Código. Trocar de aba usa `history: 'replace'`.
- **Cada aba tem a própria consulta:** Código usa a do aviso do pipeline; Tarefas, `GET /projects/:project/ticket-reading`. O carregando e o erro de uma não aparecem na outra; a aba fechada nem é consultada.
- **Atualizar agora** (nas duas abas, só admin): botão `accent` `sm` com o ícone `RefreshCw` à esquerda (`aria-hidden`), no lugar do `>`. Durante o pedido o rótulo vira "Atualizando…", o botão fica desativado e o ícone gira (parado com movimento reduzido); clique duplo envia um pedido só. Ao terminar, a região `status` diz "Leitura atualizada."; se falhar, uma `Banner` com a mensagem da API. Membro vê a nota "Só administradores atualizam a leitura na hora. Ela também roda sozinha."
- **Na aba Código** (fase 2, história 28) o mesmo botão roda antes a regra do merge. Com liberação, a região `status` diz "Leitura atualizada. :nome liberado." (`App-Config-Leitura-Liberado`); com os PRs ou os deploys não conferidos, a mesma `Banner` "Nem tudo foi conferido" do board.

### Aba Código (história 07)

Usa a mesma consulta do aviso do pipeline.

| Estado | Artboard | O que mostra |
|---|---|---|
| Com conexão | `App-Config-Leitura` | Um parágrafo explicando a leitura, a lista de serviços (nome, repositório em mono, `Tag` de estado, hora relativa) e o botão "Atualizar agora" |
| Membro | `App-Config-Leitura-Somente-Leitura` | A mesma lista, sem o botão; nota para quem não é admin |
| Sem conexão com leitura | `App-Config-Leitura-Indisponivel` | Só o texto que diz o que fazer (escolher a conexão em "Configurações > Projeto", link, e informar o repositório de cada serviço); sem lista nem botão |
| Foco na aba | `App-Config-Leitura-Foco` | O anel de foco na aba "Tarefas" (alcançada por teclado) |

- **Estado de cada serviço** (sempre em texto, nunca só por cor): `Lido`, `Falhou` (com o motivo logo abaixo: token recusado, sem acesso ao repositório, limite de requisições ou plataforma fora do ar) e `Aguardando a primeira leitura`.
- **Deploys recentes** (na página Deploys; antes se chamava "Avisos recentes"): cada linha ganha uma `Tag` de origem, "Aviso do pipeline" ou "Lido da plataforma".

### Aba Tarefas (história 24)

**Uma linha por projeto** (é o que o sistema guarda): nome da conexão, "N tickets acompanhados" (as chaves distintas dos ambientes ativos que seguem o gerenciador; "1 ticket acompanhado" no singular), `Tag` de estado e a hora relativa (`<time>`). O motivo de uma falha usa palavras de tarefas, sem "repositório".

| Estado | Artboard | O que mostra |
|---|---|---|
| Lido | `App-Config-Leitura-Tarefas` | A linha com `Lido` e a hora; "Atualizar agora" e, após atualizar, "Leitura atualizada." |
| Falhou | `App-Config-Leitura-Tarefas-Falhou` | `Falhou` e o motivo: "O gerenciador de tarefas recusou o token da conexão.", "O token não tem acesso aos tickets deste projeto.", "O gerenciador de tarefas atingiu o limite de requisições." ou "Não foi possível falar com o gerenciador de tarefas." |
| Aguardando | `App-Config-Leitura-Tarefas-Aguardando` | `Aguardando a primeira leitura`, sem hora |
| Atualizando | `App-Config-Leitura-Tarefas-Atualizando` | Botão "Atualizando…" desativado, ícone girando |
| Carregando | `App-Config-Leitura-Tarefas-Carregando` | `Skeleton` de três linhas em `role="status"` ("Carregando leituras das tarefas") |
| Erro | `App-Config-Leitura-Tarefas-Erro` | `Banner` laranja "Não foi possível carregar as leituras das tarefas", com "Tentar de novo" |
| Sem conexão com leitura | `App-Config-Leitura-Tarefas-Indisponivel` | Só o texto que manda escolher a conexão de tarefas em "Configurações > Projeto" (link); sem linha nem botão |
| Sem tickets ligados | `App-Config-Leitura-Tarefas-Sem-Tickets` | "Nenhum ambiente segue um ticket do gerenciador…", sem linha de estado |
| Membro | `App-Config-Leitura-Tarefas-Somente-Leitura` | A linha, sem o botão; a nota para quem não é admin |

- **Aguardando de novo:** quando um deploy preenche a chave de um ticket, a consulta é adiantada e, por até ~30 s, a aba mostra "Aguardando a primeira leitura" mesmo que já tenha lido antes (há uma leitura devida).
- **Teclado:** ←/→ trocam e marcam a aba, Home e End vão à primeira e à última; Tab sai da aba para o painel e dele para "Atualizar agora".
- **375px:** as duas abas ficam lado a lado, sem rolagem horizontal; a linha da conexão vai para coluna e a hora desce para a linha de baixo.

## Importação (fase 2, história 09)

Dois modais novos, abertos por um botão "Importar da plataforma" nos painéis Serviços e Ambientes (só com conexão de código no projeto). Só reusam componentes e tokens existentes (`Modal`, `ModalFooter`, `Banner`, `Select`, `Skeleton`, `Tag`); a caixa de seleção é a nativa (44px, invisível) por cima de um desenho de 20px que segue o estado dela, com o token de destaque.

| Tela | Artboard | O que mostra |
|---|---|---|
| Serviços | `App-Importar-Servicos` | Lista de repositórios (mono) com caixa de seleção e a branch base; os que já são serviço aparecem marcados, desativados e com "Já é um serviço do projeto". Resumo "N de M selecionados" e "Restam X vagas". Botão "Importar N serviços" |
| Ambientes | `App-Importar-Ambientes` | Lista de nomes (mono) com os serviços em que existem, caixa de seleção e **seletor de tipo por linha** (começa em Interno); os já cadastrados ficam desativados com "Já cadastrado". Botão "Importar N ambientes" |

- **Estados:** carregando (esqueleto), erro (faixa com "Tentar de novo"), vazio (frase e "Fechar"), enviando (botão desativado e "Importando…"), falha ao importar (faixa, nada criado), passando do limite (nota laranja "Desmarque N" e botão desativado, mas focável), leitura parcial e nomes ignorados (faixa/nota no topo).
- **Nada é criado sem a confirmação:** todas as caixas começam **desmarcadas**.
- Desativado com `aria-disabled`, sem perder o foco. O resumo e o estado de envio ficam em região `status`.

## Dev detectado e Restaurar (fase 2, história 20)

Com o ticket ligado ao gerenciador (origem Tarefas), o Dev é o responsável (`assignee`) do ticket, relido a cada consulta periódica; o QA continua só manual (depende da subtask de homologação, que muda de projeto para projeto).

- **Modos do Dev:** automático (`Tag` "Tarefas"; a troca de responsável no gerenciador muda o Dev e grava "Editado" com origem Tarefas) e manual (`Tag` "Manual"; o responsável fica só como detectado). Editar o Dev leva ao manual, a não ser que o novo nome seja o do responsável; "Restaurar" volta ao automático. Desligar o ticket do gerenciador mantém o nome e passa o Dev a manual. Com "Dev acompanha o responsável do ticket" desligado em Regras (história 26), a consulta nunca muda o nome: quando o responsável passa a diferir, o Dev vira "Manual" e o responsável aparece como detectado.
- **Bloco do detectado**, na linha do Dev do modal: só aparece com o Dev manual diferente do responsável. Mesmo desenho do detectado de deploy (borda esquerda `line-strong`): "Responsável do ticket" em `fg-muted` 12px, o nome com a `Tag` "Tarefas" e o botão "Restaurar" (rótulo acessível "Restaurar o Dev do ticket"). No sucesso o foco vai ao nome do Dev.
- **Dev apagado à mão** não volta sozinho enquanto o responsável for o mesmo; volta quando ele mudar.

## Deploy detectado e Restaurar (fase 2, história 10)

Muda só a seção "Serviços" do modal. Reusa `Tag`, `Button` e os tokens; nenhuma cor nova.

| Estado | Artboard | O que mostra |
|---|---|---|
| Automático e manual divergente | `App-Drawer-Detectado` | `ui` com a `Tag` "Pipeline" (segue os deploys); `server` em "Manual" com o bloco do detectado abaixo |

- **Modos de cada serviço:** automático (a `Tag` diz a fonte, "Pipeline" ou "Código"; cada deploy novo muda a linha) e manual (a `Tag` "Manual"; o deploy fica só como detectado). Editar à mão leva ao manual; "Restaurar", ou um deploy da mesma branch, volta ao automático.
- **Bloco do detectado:** só aparece quando o serviço está em manual e o último deploy difere da branch ou da data digitadas. Borda esquerda `line-strong`, "Detectado · há 5 min" em `fg-muted` 12px, a branch em mono com a `Tag` da fonte e o botão secundário "Restaurar" (44px). O rótulo acessível do botão leva o nome do serviço ("Restaurar a branch de server").
- **Restaurando:** o botão fica desativado com "Restaurando…" (clique duplo envia um só). Se o ambiente mudou nesse meio-tempo, ou falhou, os avisos de sempre (`Banner` no modal) e o board se atualiza.
- **375px:** a branch detectada quebra linha como a outra; o botão fica abaixo dela.

## Ticket pela branch deployada (fase 2, história 19)

Um deploy numa branch com ticket preenche o ticket **vazio** do ambiente (origem da fonte, ou Tarefas com a conexão de tarefas). Ticket que já existe nunca é trocado; quando não combina, card e modal avisam. Reusa `Note`, a frase de divergência e os tokens; nenhuma cor nova.

| Estado | Artboard | O que mostra |
|---|---|---|
| Serviço em outro ticket | `App-Drawer-Ticket-Deploy` | Hydra no PAY-88 com `batch` deployado em `feat/PAY-91-estorno`: card com "Serviço em outro ticket: PAY-91." e modal com o aviso "Deploy em outro ticket" |
| Sem ticket, tickets diferentes | `App-Drawer-Ticket-Varios` | Hydra sem ticket, serviços no PAY-88 e no PAY-91: card com "Serviços em tickets diferentes: PAY-88 e PAY-91." e modal com o aviso "Ticket não preenchido" |

- **Card:** depois da frase de divergência, no mesmo estilo (`text-[13px] text-bloqueado`), chaves em mono. Até duas chaves; com mais, a primeira e "mais n".
- **Modal do ambiente:** aviso no alto da coluna principal, depois do de divergência, com `TriangleAlert`. "Deploy em outro ticket": "Fora do ticket do ambiente (PAY-88): batch em PAY-91. Para trocar o ticket, clique nele em “Ligado a”." "Ticket não preenchido": "Os serviços estão em tickets diferentes: ui, server e menu em PAY-88; batch em PAY-91. Escolha o ticket em “Ligado a”." Serviços e chaves em mono, todos listados.
- O aviso vale mesmo com a validação de consistência desligada (é sobre o ticket). Serviço na própria branch base não conta.
- **375px:** as frases quebram linha (`wrap-anywhere`), como a de divergência.

## Histórico (fase 1, história 11)

Rota `/p/:projeto/historico`. Só reusa componentes e tokens existentes. Referência: `App-Historico` e os estados `App-Historico-Carregando`, `-Vazio`, `-Sem-Resultado` e `-Erro`.

- **Filtros:** Ambiente (mono; só os ativos), Tipo (os oito tipos de evento: Ambiente criado, Ambiente arquivado, Edição, Reserva, Liberação, Expiração, Bloqueio, Desbloqueio) e Período (7 dias, Hoje, 30 dias). Vivem no endereço (`?ambiente=&tipo=&periodo=`, padrão 7 dias); valor desconhecido volta ao padrão. A spec vence o desenho antigo, que listava Deploy e Status.
- **Lista:** um grupo por dia no fuso do navegador (`Hoje · quarta, 25 nov`, `Ontem · …`, `Segunda, 23 nov`), do mais recente ao mais antigo. Linha: hora (mono), ambiente (`EnvName inline`, com ponto do status de hoje; arquivado sem ponto e com "arquivado" abaixo), frase (verbo em negrito; branches, tickets e serviços em mono) e `Tag` da origem. Em largura estreita rola só a caixa da tabela (`min-w-[700px]`).
- **Páginas:** botão "Carregar mais" (`Button ghost`) abaixo da lista, que some na última página. O mesmo dia dividido entre páginas continua num grupo só.
- **Estados:** carregando (esqueleto da tabela, `role="status"`), vazio (`env log --project=:projeto` · "Nenhum evento no período"), filtro sem resultado ("Nenhum evento com esses filtros" e "Limpar filtros"), erro (faixa vermelha com "Tentar de novo"; os filtros continuam na tela) e erro ao carregar mais (faixa abaixo da lista, que fica).
- **Select:** passa a ter setas de rolagem nas pontas da lista longa e mensagem na lista vazia (`emptyText`).

## Ticket vindo do gerenciador (fase 2, história 11)

Reservar e o campo do ticket no modal têm a busca de ticket na conexão de tarefas do projeto. Componente: COMPONENTS.md > "Campo de ticket com busca (TicketField)". Sem conexão de tarefas, as telas ficam como antes.

| Tela | Artboard | O que muda |
|---|---|---|
| Reservar, busca aberta | `App-Reservar` | Refeita com o modal do ambiente livre ao fundo (como `App-Bloquear`). "Ticket (opcional)" vira combobox; a dica passa a "Busque pela chave ou pelo título. Sem ticket, o ambiente fica reservado só no seu nome." |
| Reservar, buscando | `App-Reservar-Buscando` | Linha "Buscando no gerenciador de tarefas…" na lista |
| Reservar, sem resultado | `App-Reservar-Busca-Vazia` | "Nenhum ticket encontrado para “AC-9999”. A chave digitada vale mesmo assim." |
| Reservar, falha da busca | `App-Reservar-Busca-Falha` | Ícone de alerta e "Não foi possível buscar no gerenciador de tarefas. Digite a chave e o título." Os campos seguem valendo |
| Reservar, ticket escolhido | `App-Reservar-Ticket-Ligado` | O bloco do ticket ligado no lugar de "Ticket" e "Título do ticket"; "Digitar à mão" volta aos campos |
| Modal, busca aberta | `App-Ambiente-Ticket-Busca` | O campo "Chave" do ticket em "Ligado a" é o combobox; a lista é mais larga que o campo |
| Modal, ticket ligado | `App-Ambiente-Ticket-Ligado` | O editor mostra o bloco do ticket ligado (chave, status e título) no lugar da chave e do título |

- Escolher um ticket na lista o **liga** ao gerenciador: título e status não são digitados e a API os relê de tempos em tempos (mudanças entram no Histórico como "Editado", origem Tarefas). Ticket digitado é manual e nunca é consultado.
- Ticket que a plataforma não encontra ao salvar: erro no campo "Este ticket não foi encontrado no gerenciador de tarefas." Plataforma fora do ar não impede reservar nem editar.
