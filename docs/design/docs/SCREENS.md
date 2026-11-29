# Telas, comportamento e regras

Cada tela tem um artboard no artifact "`.env — Design final`" (mesmo nome entre parênteses).

## Modelo de dados (sugestão)
```ts
type Status = 'livre' | 'reservado' | 'uso' | 'bloqueado';
type Origem = 'github' | 'jira' | 'manual';

interface Ambiente {
  id: string; nome: string;               // "Lyra" (caixa original; exibir minúsculo por classe)
  tipo: 'interno' | 'externo' | 'base';
  githubEnvironment: string;              // "lyra"
  status: Status;
  desde?: string;                         // início do status atual
  ticket?: { chave: string; titulo: string; statusJira: string };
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
- **Origem da informação** (Tag Jira / GitHub / Manual em cada dado): deploys, branches e PRs vêm do GitHub (por *environment* e repositório); ticket, status do Jira e pessoas vêm do Jira; reservas, bloqueios e edições são manuais.
- **Ticket ↔ ambiente:** extraído do nome da branch com a regex configurável (padrão `[A-Z]+-\d+`), por serviço. Branches de serviços diferentes com tickets diferentes = divergência.
- **Status "em uso":** o deploy mais recente está numa branch de feature (≠ base: `main`/`master`/release) **e** essa branch ainda existe no GitHub **e** o ticket ligado tem status do Jira entre os escolhidos nas Configurações (padrão `in homolog`; pode incluir `ready for qa`). Branch base consistente nos serviços sem reserva = **livre**.
- **Descoberta do QA:** assignee da subtask de homologação do ticket; Dev: assignee do ticket.
- **Equipe/organização:** o nome do conceito ("equipe" na UI por enquanto) ainda não foi decidido; manter o rótulo num único lugar (constante de i18n) para trocar fácil.
- **Serviços alinhados:** os 4 serviços (ui, server, batch, menu) na mesma branch. Senão: `3/4`, aviso laranja no card e no drawer apontando o serviço divergente.
- **Reservar:** ticket opcional (busca no Jira), prazo (4 horas, 1 dia, 3 dias, até liberar; padrão = Configurações, 1 dia), nota opcional. Resultado: status reservado em nome de quem reservou até o prazo. Ao expirar, volta a livre.
- **Liberar:** encerra a reserva (ou o uso manual) e volta a livre; nota opcional; opção de avisar quem reservou. Só quem reservou (ou admin) libera.
- **Bloquear:** motivo (Migração de banco, Deploy quebrado, Manutenção de infra, Outro), descrição (aparece no card), previsão opcional, avisar quem está usando. Bloqueado ignora o sync para o status (continua mostrando deploys). **Desbloquear** devolve ao status detectado.
- **Edição manual:** Status, Ticket, Dev e QA são editáveis; o valor editado vira "Editado manualmente" com o detectado ao lado e "restaurar"; **o sync não sobrescreve campos manuais** até restaurar.
- **Liberação automática** (configurável, ligada): quando a branch do ambiente é removida/mergeada, o ambiente volta a livre.
- **Sem fila de espera** nesta versão (não implementar; não deixar ganchos visíveis na UI).
- **Sync:** indicador "GitHub + Jira · sincronizado há 1 min" + botão atualizar (44×44, `aria-label="Sincronizar agora"`). Atualização automática em intervalo e ao focar a aba.

## Telas
1. **Board** (`App-Board`): linha `$ env status --project=atlas` + tokens de contagem por status (clicar destaca a coluna e esmaece as outras; clicar de novo limpa) + indicador de sync. Quatro colunas na ordem livres, reservados, em uso, bloqueados. Cards como em COMPONENTS.md.
2. **Drawer por status** (`App-Drawer` em uso, `-Hydra` divergência, `-Livre`, `-Reservado`, `-Bloqueado`): ações conforme tabela do Drawer. Sem histórico no drawer (fica na página própria). Tag de origem em cada dado.
3. **Editar informações** (`App-Drawer-Editar`): nota "o que você editar fica marcado como manual…", campos Status (select), Ticket (mono), Dev, QA, cada um com a dica do valor detectado e a origem; "restaurar" nos editados. Salvar (`> Salvar alterações`) / Cancelar.
4. **Reservar** (`App-Reservar`), **Bloquear** (`App-Bloquear`), **Liberar** (`App-Liberar`): modais. Select aberto: `App-Select-Aberto`.
5. **Histórico** (`App-Historico`): filtros Ambiente, Tipo, Período (7 dias, Hoje, 30 dias); eventos agrupados por dia, mais recentes primeiro; cada linha com hora, ambiente (inline com ponto de status), texto (verbo em negrito, branches/tickets em mono) e Tag da origem.
6. **Configurações** (`App-Config`): painéis **Ambientes** (tabela nome/tag/GitHub environment + Editar; `+ Novo ambiente`), **Serviços** (serviço, repositório, branch base), **Regras** (status do Jira em uso, validar consistência de branch, regex do ticket, liberar automaticamente, prazo padrão). Salvar/Descartar no fim.
7. **Login** (`App-Login`): só `> Continuar com Google`. Sem e-mail, senha ou links. Ver "Acesso (fase 1)".
8. **Criar equipe** (`App-Onb-Empresa`): nome, endereço (slug em mono) e primeiro projeto, sem stepper. Ver "Acesso (fase 1)". `App-Onb-GitHub` e `App-Onb-Jira` ficam para a fase de integrações.

## Estados, busca e menu da equipe (artboards no grupo "Estados, busca e menu da equipe")
- **Board vazio** (`App-Board-Vazio`): painel tracejado com `$ env list --project=atlas`, título "Nenhum ambiente ainda", texto, ações `> Importar do GitHub` (principal) e "Criar ambiente"; mostra quantos environments foram encontrados.
- **Carregando** (`App-Board-Carregando`): colunas reais com cabeçalho e contagem `–`, cards em esqueleto no formato do card (barras `bg-avatar` com pulso de opacidade; sem animação com `prefers-reduced-motion`). Container `role="status" aria-busy="true"` com texto "Carregando ambientes" para leitor de tela.
- **Erro de sincronização** (`App-Board-Erro`): faixa `role="alert"` laranja acima do board: título, detalhe com código do erro e idade dos dados mostrados, botões "Tentar de novo" (laranja, com ícone) e "Ver conexões". O indicador de sync vira laranja ("GitHub · falhou · Jira · sincronizado há 12 min"). O board continua visível com os últimos dados.
- **Sem permissão** (`App-Sem-Permissao`): ver "Acesso (fase 1)".
- **Busca ⌘K** (`App-Busca`): diálogo de 640px a 96px do topo; campo de 56px; grupos Ambientes, Tickets, Branches, Pessoas; item selecionado em `accent/10` com texto `accent`; rodapé com atalhos (↑↓ navegar, Enter abrir, Esc fechar). **Sem resultado** (`App-Busca-Vazia`): "Nada encontrado para “zzz”" e dica de como buscar.
- **Menu da equipe** (`App-Menu-Equipe`): ao clicar no avatar `AC` da nav abre um menu de 320px alinhado à direita (`role="menu"`, `aria-haspopup`, `aria-expanded`): cabeçalho com avatar, nome e `env.app/slug`; Membros (nº de pessoas), Conexões (status GitHub/Jira com ponto verde), Configurações da equipe; "Trocar de equipe" (lista com check na atual) e "Criar nova equipe"; dados do usuário (nome, e-mail) e Sair. Fecha com Esc, clique fora ou ao escolher um item; foco volta ao avatar.

## Acesso (fase 1)
Todas as telas desta seção usam `AuthLayout` (logo no topo, sem nav, menu lateral ou seletor de projeto). As rotas de projeto e de membros usam a casca: ver "Casca e projetos (fase 1)".

### Rotas e estados
| Rota | Situação | Tela |
|---|---|---|
| `/login` | padrão | `App-Login` |
| `/login` | indo ao Google | `App-Login-Redirecionando` |
| `/login` | falha ao iniciar ou no retorno | `App-Login-Erro` |
| `/auth/callback`, rotas protegidas | trocando o código ou consultando `/me` | `App-Sessao-Carregando` |
| rotas protegidas | `/me` falhou (exceto 401) | `App-Sessao-Erro` |
| `/onboarding/equipe` | formulário vazio | `App-Onb-Empresa` |
| `/onboarding/equipe` | erro nos campos | `App-Onb-Empresa-Erro` |
| `/onboarding/equipe` | enviando | `App-Onb-Empresa-Enviando` |
| `/onboarding/equipe` | erro geral | `App-Onb-Empresa-Falha` |
| `/sem-permissao` | não é membro nem convidado | `App-Sem-Permissao` |

`/` exige login e leva o membro ao projeto padrão (se não estiver na lista, ao primeiro; sem projeto, mostra "Nenhum projeto ainda") (no futuro pode virar uma página pública de apresentação). A tela de status da API fica em `/status`, pública. Sessão ausente ou expirada leva a `/login`.

### Login
- Um único botão. Ao clicar, fica desativado (só por `aria-disabled="true"`, sem perder o foco; novas ativações são ignoradas), mantém o rótulo e a linha de situação abaixo mostra "Abrindo o Google…". Se a página voltar do cache do navegador (botão Voltar), o botão volta a ficar ativo.
- Falha: `Banner` laranja acima do botão, "Não foi possível entrar" / "O login com o Google não foi concluído. Tente de novo." Texto fixo: nunca repetir o parâmetro `error` da URL.

### Criar equipe
- Começa vazio. O endereço acompanha o nome (slug) até a pessoa editá-lo. O slug do primeiro projeto é derivado do nome e não aparece na tela.
- Erros ficam abaixo do campo, depois da dica; o foco vai ao primeiro campo com erro. Textos: "Informe o nome da equipe.", "Informe o nome do primeiro projeto.", "Informe o endereço." (endereço vazio), "Use letras minúsculas, números e hífens, sem hífen no começo ou no fim." (formato), "Use ao menos 2 letras ou números no nome do projeto."
- Enviando: só "Criar equipe" fica desativado (só por `aria-disabled="true"`, sem perder o foco; novos envios são ignorados); abaixo das ações, "Criando a equipe…".
- Erro geral: `Banner` laranja entre o último campo e as ações, título "Não foi possível criar a equipe" e, no detalhe, a mensagem da API (sem resposta: "Confira sua conexão e tente de novo."). Os valores digitados ficam. Se a equipe já existir (409), consultar `/me` de novo e seguir para a tela do estado retornado.
- Criada a equipe, a tela passa ao board do primeiro projeto, com o foco no `h1`. "Sair" durante o envio leva a `/login` e a resposta que chegar depois é ignorada.
- Ações: `> Criar equipe` (Enter envia) e "Sair". Não há "Voltar".

### Sem permissão
Painel tracejado com cadeado, `h1` "Você não tem acesso a esta equipe", texto sobre convite, "E-mail em uso" com o e-mail (quebra a linha se for longo) e "Sair". Sem "Pedir acesso", sem lista de administradores e sem nome de equipe ou projeto (quem está de fora não recebe esses dados).

### Sessão
- Carregando: painel em esqueleto com `role="status"`, `aria-busy="true"` e o texto "Carregando sua sessão" para leitor de tela. Sem pulso com `prefers-reduced-motion`.
- Falha: `Banner` laranja "Não foi possível carregar sua conta" / "Confira sua conexão e tente de novo." (com 429: "Muitas requisições. Aguarde um instante e tente de novo."; o texto não muda durante a nova tentativa) com "Tentar de novo" (laranja, 44px, ícone) e "Sair" (ghost, 44px). Durante a nova tentativa só "Tentar de novo" fica desativado (só por `aria-disabled="true"`, sem perder o foco; novos acionamentos são ignorados). `h1` só para leitor de tela.

### Sair
Encerra a sessão só neste navegador, limpa os dados em cache e leva a `/login`, mesmo se o servidor de login falhar. Depois de "Sair", o próximo login nesta aba não volta ao endereço anterior; quando a sessão expira, ele volta.

### Foco e telas estreitas
- Anel de foco em acento em botões e campos. Ordem do Tab igual à ordem visual.
- Em 375px: margens de 16px, cartão com padding 20, ações quebram linha se faltar espaço, sem rolagem horizontal. Botões 48px (44px dentro de faixa).

## Casca e projetos (fase 1)

Vale sobre o que as seções acima descrevem para busca, menu da equipe e menu lateral. Cada artboard é responsivo: abra em 375px para ver a tela estreita.

### Rotas e artboards
| Rota | Situação | Tela |
|---|---|---|
| `/p/:projeto` | board (marcador) | `App-Projeto-Board` |
| `/p/:projeto/historico` | marcador | `App-Projeto-Historico` |
| `/p/:projeto/configuracoes` | painel "Projeto" | `App-Projeto-Config` |
| `/equipe/membros` | membros e convites, sem projeto atual (ver "Membros e convites (fase 1)") | `App-Equipe-Membros` |
| `/` | membro sem projeto ativo | `App-Projetos-Vazio` |
| `/p/:projeto` e filhas | projeto inexistente, arquivado ou de outra equipe | `App-Projeto-Nao-Encontrado` |
| rotas da casca (exceto membros) | carregando a lista | `App-Projetos-Carregando` |
| rotas da casca | falha sem dados (em membros, a faixa acima da página) | `App-Projetos-Erro` |
| rotas da casca | falha com dados na tela | `App-Projetos-Atualizacao-Falha` |
| (casca) | menu lateral recolhido; aberto em tela estreita; nomes longos | `App-Casca-Recolhida`, `App-Casca-Menu-Aberto`, `App-Casca-Nomes-Longos` |
| (casca) | seletor de projeto aberto | `App-Casca-Seletor-Aberto`, `App-Casca-Seletor-Longo` |
| (casca) | menu da equipe | `App-Menu-Equipe-Fase1`, `App-Menu-Equipe-Sem-Projeto` |
| (modal) | novo projeto | `App-Projeto-Novo`, `-Erro`, `-Conflito`, `-Enviando`, `-Falha` |
| (modal) | renomear | `App-Projeto-Renomear`, `-Erro`, `-Enviando`, `-Falha` |
| (modal) | arquivar | `App-Projeto-Arquivar`, `-Ultimo`, `-Enviando`, `-Falha` |

`App-Menu-Equipe`, `App-Board` e `App-Config` continuam como referência das histórias seguintes. `App-Projeto-Provisorio` saiu das rotas.

### Larguras
- Um corte só: **estreita abaixo de 768px** (`max-width: 767.98px`; `md` do Tailwind para cima é larga).
- Larga: menu lateral ao lado do conteúdo, sem quebra de linha (`flex-nowrap`, conteúdo `flex-1 min-w-0`). Conteúdo com `px-6 pt-5 pb-12`.
- Estreita: `px-4` na nav e no conteúdo. A nav tem duas linhas: botão do menu e logo; depois seletor (largura `calc(100% - 56px)`) e avatar. A ordem visual segue a do Tab. Menu lateral recolhido não é exibido (resta o botão da nav); aberto ocupa a largura toda, acima do conteúdo, com borda inferior, e empurra a página.
- Uma única escolha salva para as duas larguras. Sem escolha: expandido na larga, fechado na estreita. Navegar não fecha o menu.

### Casca
- Ordem do Tab: botão do menu, logo, seletor, avatar, menu lateral, conteúdo. Sem busca.
- Logo é link para `/`, nome acessível ".env, início", altura 44.
- Foco: anel de acento (`:focus-visible`) em todos os controles.
- Bloco da equipe é estático (sem chevron, sem foco). Nome longo corta com reticências e tem `title`.
- Menu lateral: projetos na ordem da API. Atual com `›` e sub-itens Board, Histórico, Configurações (`aria-current="page"` na seção). Os demais levam ao board deles. Nomes longos cortam com reticências e têm `title`.
- "Novo projeto" fica no fim da lista (expandido: ícone `Plus` e rótulo em `fg-muted`; recolhido: botão 44×44 após as siglas). Abre o modal. Desativado enquanto não há lista (carregando ou falha).
- Recolhido: equipe (estática), siglas, "Novo projeto", separador, ícones das seções (só com projeto atual) e "Expandir menu lateral". A sigla do projeto atual tem fundo, borda e `aria-current="true"`; `aria-current="page"` fica só na seção.
- Sem projeto atual (`/equipe/membros`, vazio, não encontrado): lista sem sub-itens e seletor com "escolher".
- Lista no menu lateral: carregando mostra três barras (texto "Carregando projetos" só para leitor de tela, `aria-busy` na `nav`); falha, "Não foi possível carregar os projetos."; vazia, "Nenhum projeto.".
- Seletor: prefixo `~/projetos/` e slug; escolher leva ao board. Sem projeto atual, "escolher"; desativado com "carregando…", "indisponível" ou "nenhum".

### Menu da equipe
Cabeçalho (sigla, nome da equipe, slug em mono), "Membros" (`/equipe/membros`, sem contagem), "Configurações" (do projeto atual; fora de um projeto, do padrão), separador, nome e e-mail, "Sair". Sem projeto, "Configurações" fica desativado com a dica "sem projeto". Sem Conexões, troca ou criação de equipe. Esc, clique fora e escolher um item fecham; o foco volta ao avatar.

### Páginas
Cabeçalho de página (`PageHeader`): caminho em mono e `h1`.

| Página | Caminho | `h1` | Corpo |
|---|---|---|---|
| Board | `~/projetos/:projeto` | Board | `env status --project=:projeto` · "Board em construção" · "Os ambientes do projeto :nome vão aparecer aqui." |
| Histórico | `~/projetos/:projeto/historico` | Histórico | `env log --project=:projeto` · "Histórico em construção" · "Os eventos do projeto :nome vão aparecer aqui." |
| Configurações | `~/projetos/:projeto/configuracoes` | Configurações | painel "Projeto" e a nota "Ambientes, serviços e regras chegam em breve." |
| Membros | `~/equipe/membros` | Membros | ver "Membros e convites (fase 1)" |

- **Nenhum projeto:** `env project list`, `h1` "Nenhum projeto ainda", "Crie um projeto para organizar os ambientes de homologação da equipe.", `> Criar projeto`.
- **Não encontrado:** `env status --project=:slug`, `h1` "Projeto não encontrado", "O endereço pode estar errado, ou o projeto foi arquivado.", link `> Voltar ao início` (destino: projeto padrão, senão o primeiro, senão `/`). O texto não distingue projeto de outra equipe.
- **Carregando:** esqueleto de cabeçalho e painel, `role="status"`, `aria-busy="true"`, "Carregando projetos" e `h1` "Projeto", ambos só para leitor de tela.
- **Falha sem dados:** `Banner` laranja "Não foi possível carregar os projetos" / "Confira sua conexão e tente de novo." com "Tentar de novo"; `h1` só para leitor de tela "Falha ao carregar os projetos". Durante a nova tentativa o botão fica desativado, sem perder o foco (ver "Membros e convites" > Destino do foco).
- **Membros sem a lista:** `/equipe/membros` não depende dos projetos. A página aparece enquanto a lista carrega (sem o esqueleto de projetos) e, se ela falhar, com a faixa "Não foi possível carregar os projetos" acima da página, sem o `h1` oculto (a página já tem o dela).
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
- Um projeto que chega em segundo plano não fecha "Novo projeto" aberto em `/`. Se o modal aberto por "Criar projeto" for fechado sem criar, já havendo projeto, a tela passa ao board dele, com o foco no `h1`.
- Sucesso: criar leva ao board do novo e põe o foco no `h1`, de onde quer que o modal tenha sido aberto; renomear fecha, devolve o foco ao botão "Renomear" e atualiza menu e painel; arquivar leva ao primeiro projeto restante ou a `/` e põe o foco no `h1`.
- Fechar sem concluir (X, Esc, Cancelar, clique fora) devolve o foco ao botão que abriu; reabrir começa limpo.

### Painel "Projeto"
Em Configurações: `h2` "Projeto", "Nome" e "Endereço" (mono, só leitura) em lista de definição, botões "Renomear" (ghost, 44) e "Arquivar" (laranja, 44, ícone `Archive`).

## Membros e convites (fase 1)

Rota `/equipe/membros`, dentro da casca, sem projeto atual. `PageHeader` com `~/equipe/membros` e `h1` "Membros". Substitui o marcador "Em breve". Componentes: ver COMPONENTS.md > "Membros e convites". Não há foto: o `Avatar` mostra iniciais. Nada fica na URL.

### Artboards
| Situação | Tela |
|---|---|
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

## Responsivo
- Corte entre tela estreita e larga em 768px: ver "Casca e projetos (fase 1)" > Larguras.
- ≥ 1320px de conteúdo: layout B. Abaixo: o conteúdo ocupa a largura disponível.
- Em tela estreita: menu lateral recolhido vira só o botão da nav; colunas rolam na horizontal; tabelas rolam em caixa própria; drawer ocupa a largura toda.

## Testes de aceitação (resumo)
- Tab percorre: botão de menu → logo → seletor → busca → avatar → menu lateral → conteúdo; foco sempre visível.
- Clicar em qualquer ponto do card abre o drawer; clicar em "Reservar ambiente" abre o modal, não o drawer.
- Esc fecha drawer e modais; foco volta ao card de origem.
- Alternar o menu lateral preserva a escolha ao recarregar.
- Nenhum texto de interface com contraste < 4.5:1; nenhum alvo < 44px.
