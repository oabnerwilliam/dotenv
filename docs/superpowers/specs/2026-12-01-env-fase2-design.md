# .env — Design da Fase 2 (integrações e neutralidade de plataforma)

Data: 2026-12-01 · Status: **aprovado em 2026-12-01** (white label = neutralidade de ferramentas; §6 aprovada; status com nomes reais da plataforma)

**Atualização (2026-12-29, [chore 22](../../backlog/chore/22-pagina-deploys.md)):** a página "Aviso do pipeline" passou a se chamar **Deploys** (`/configuracoes/deploys`), em três cards. Onde este documento cita o nome ou o endereço antigo da página, vale o novo.

Itens marcados com **(proposta)** partiram de quem escreveu o documento e ainda precisam da sua aprovação. O que não tem marca foi decidido por você na conversa de 2026-12-01.

O repositório é público: empresa, produtos, pessoas, ambientes e plataformas "de empresa" citados são **fictícios** (Acme, Atlas, Vega, Lyra, Hydra).

## 1. Intenção

A Fase 1 entrega o controle manual: o board mostra o estado de cada ambiente, mas alguém digita ticket, branches e datas. O valor do .env aparece quando ele **descobre sozinho** o que está em cada ambiente.

A Fase 2 liga o .env às ferramentas da empresa, **sem prendê-lo a uma marca**. Qualquer empresa, com qualquer repositório de código e qualquer gerenciador de tarefas, deve poder usar o produto. É o que chamamos de *white label* neste documento (ver §2, "Fora do escopo", para o que a palavra **não** inclui).

Motivo da mudança de ordem: o autor considera que o bruto da Fase 1 está pronto e o resto são incrementos. Ver §10 para a consequência disso nas histórias ainda abertas.

## 2. Objetivos, não objetivos e anti-objetivos

### Entra na Fase 2
- **Núcleo neutro**: modelo de dados, contratos e interface sem nome de marca (§6, §7).
- **Conexões da equipe** com plataformas de código e de tarefas, escolhidas por projeto (§5).
- **Branches e deploy por serviço** detectados sozinhos (§5.3).
- **Ticket, título e status** vindos do gerenciador de tarefas, com busca em vez de digitação.
- **Status automático e liberação automática**, com regras configuráveis por projeto (§8).
- **Importar ambientes e serviços** da plataforma ao conectar.
- Indicador de sincronização, erro de sincronização e "restaurar" (valor detectado × manual).
- Plataformas, nesta ordem (§9): **GitHub e Jira** → GitLab → Azure DevOps (Repos e Boards) → Bitbucket → Taiga.

### Fica para depois
- OAuth por plataforma ("Conectar com GitLab"). O modelo reserva o espaço; só token entra agora.
- Marca própria por empresa (logo, cores, domínio). Ver "Fora do escopo".
- Busca ⌘K, envio de e-mails e notificações, fila de espera, várias equipes por pessoa, cadastro aberto de empresas.
- Plataformas além das listadas. Um adaptador novo deve ser possível sem mexer no núcleo (§5.1).

### Fora do escopo
- "White label" aqui significa **neutro quanto às ferramentas** (qualquer versionador, qualquer gerenciador de tarefas). **Não** inclui personalizar a aparência do .env para cada cliente. Se você quis dizer também isso, é outra frente, a desenhar à parte.

### Anti-objetivos (seria falha mesmo funcionando)
- O núcleo conhecer nome de marca: código, coluna, enum, rótulo de tela ou regra com "github" ou "jira" fora dos adaptadores.
- Uma sincronização sobrescrever o que alguém editou à mão.
- Token ou segredo de plataforma exposto: no repositório, em log, em resposta da API ou no navegador.
- Dados de uma equipe lidos ou alterados por outra (isolamento da Fase 1 continua valendo).
- Automação que libere ou mude um ambiente sem deixar rastro no histórico.
- Exigir que a empresa edite pipelines ou aceite permissões de escrita nas plataformas para o básico funcionar. O .env só **lê**.
- Interface que se afaste das telas de `docs/design/` sem motivo registrado.

## 3. Restrições
- Continuam valendo as da Fase 1: monorepo, React + Vite + Tailwind v4, NestJS, Postgres no Supabase, repositório público, API como única porta para o banco.
- Ambiente atual: Node 22, pnpm 10, Docker 28, Windows 11.
- Não há dados reais em produção: a Fase 1 não foi publicada. Por isso as renomeações da §6 custam pouco **agora** e custariam muito depois da publicação.
- O autor está aprendendo: entregas explicam o que o código faz e por quê.

## 4. Abordagens consideradas

### 4.1 Como o .env descobre o que há em cada ambiente
| Abordagem | A favor | Contra |
|---|---|---|
| **A. Aviso do pipeline + leitura nativa** (escolhida) | O aviso funciona igual em qualquer plataforma e resolve a pendência do §12 da Fase 1 (o GitHub não informa o ambiente de destino). A leitura nativa dispensa edição de pipeline onde a plataforma já informa | Dois caminhos para manter e para conciliar |
| B. Só leitura nativa | Nenhuma mudança no pipeline da empresa | Bitbucket quase não expõe isso; GitHub não diz o ambiente quando ele é escolhido no disparo manual (caso do Atlas) |
| C. Só aviso do pipeline | Uma regra para todos | Toda empresa precisa editar pipeline para começar |

### 4.2 Onde moram as conexões
| Abordagem | A favor | Contra |
|---|---|---|
| **A. Da equipe, escolhidas por projeto** (escolhida) | Cobre quem mistura ferramentas (GitLab + Jira) e quem migra aos poucos; credencial cadastrada uma vez | Mais uma entidade e uma tela |
| B. Uma de código e uma de tarefas por equipe | Mais simples | Quebra para quem tem times em ferramentas diferentes |
| C. Dentro de cada projeto | Máxima flexibilidade | Credencial repetida, difícil de administrar |

### 4.3 Como a empresa autoriza o .env
| Abordagem | A favor | Contra |
|---|---|---|
| **A. Token colado pelo admin, guardado cifrado; modelo pronto para OAuth** (escolhida) | Mesmo formato em todas as plataformas, inclusive self-hosted; não exige registrar um app do .env em cada uma | A rotação do token fica com a empresa |
| B. OAuth em cada plataforma | Melhor experiência | Registro e aprovação de app por plataforma; self-hosted complica |

### 4.4 Ordem de entrega das plataformas
| Abordagem | A favor | Contra |
|---|---|---|
| **A. Núcleo neutro + GitHub e Jira, depois uma por história** (escolhida) | Você usa os dois, então dá para conferir de verdade; cada adaptador novo prova que o núcleo não ficou preso | Neutralidade só é provada aos poucos |
| B. Núcleo + duas plataformas que você não usa | Prova a neutralidade cedo | Sem uso real para conferir |
| C. Todas em paralelo | Rápido no papel | Núcleo decidido sem ter visto um adaptador funcionando; risco de refazer |

## 5. Arquitetura

```
Pipeline da empresa ──aviso de deploy──┐
Plataformas (webhook / leitura) ───────┼──> Ingestão ──> observações ──> regras ──> ambiente
Gerenciador de tarefas (busca/webhook) ┘          (núcleo, sem marca)
        ▲                                                  │
        └── adaptadores: um por plataforma ────────────────┘
```

### 5.1 Adaptadores (portas) **(proposta)**
O núcleo fala com duas interfaces; cada plataforma é um adaptador que as implementa.

- **Código** (`CodeProvider`): validar credencial, listar repositórios e ambientes da plataforma, ler deploys recentes de um repositório, ler o estado de um pull/merge request, traduzir webhooks para observações.
- **Tarefas** (`TrackerProvider`): validar credencial, buscar tickets, ler um ticket (título, status, responsável), listar os status com o **nome exato** que a plataforma usa, traduzir webhooks.

Um registro `providers` mapeia o identificador (`github`, `gitlab`, `bitbucket`, `azure_devops`, `jira`, `taiga`, `azure_boards`) ao adaptador e ao seu **nome de exibição**. Só os adaptadores e esse registro conhecem os nomes das marcas. Um teste automatizado varre o núcleo e falha se achar um nome de marca fora deles (anti-objetivo 1).

### 5.2 Conexões
- **Conexão** pertence à equipe: tipo (`code` ou `tracker`), plataforma, nome dado pela equipe, endereço base (para self-hosted), credencial cifrada, estado (ok, credencial inválida, sem acesso, limite de requisições) e a última verificação.
- **Projeto** escolhe no máximo uma conexão de código e uma de tarefas. Pode escolher conexões de plataformas diferentes.
- **Serviço** aponta para um repositório da conexão de código do projeto (referência estruturada, não texto livre).
- Só **admin** cria, edita e remove conexões. Membro vê o estado, nunca a credencial.
- Credencial: o admin cola um token; a API o cifra antes de gravar (§11). O modelo reserva um campo de "tipo de credencial" para o OAuth futuro.

### 5.3 Como os dados chegam
Duas entradas alimentam a mesma estrutura neutra, a **observação de deploy**: projeto, ambiente (como o pipeline o nomeia), serviço, branch, commit opcional, horário e a fonte.

1. **Aviso do pipeline** (base universal): um endereço da API que o pipeline da empresa chama no fim do deploy. Cada projeto tem um **token de ingestão** próprio, só de escrita nessa rota, guardado como hash. A tela de Configurações mostra um trecho pronto para copiar, por plataforma (GitHub Actions, GitLab CI, Bitbucket Pipelines, Azure Pipelines). Resolve o §12 da Fase 1: o ambiente de destino vai explícito na chamada.
   **Identidade do pipeline (OIDC)** (fase 4, história 02): o token continua valendo, e o aviso também pode provar quem é sem segredo, com o JWT que a plataforma de pipeline assina para cada job (por ora, o GitHub Actions). O admin cadastra, no painel, quais repositórios (`dono/nome`) podem avisar o projeto; o workflow cita o projeto no cabeçalho `X-Project-Id` (o JWT diz o repositório, não o projeto). A API confere a assinatura com as chaves públicas da plataforma, o emissor, a audiência (o endereço público da API, `PUBLIC_API_URL`), a validade e o algoritmo (só RS256) e aceita o aviso só se o repositório estiver cadastrado **naquele** projeto. A identidade é o número do repositório e do dono, gravado no primeiro aviso válido (um repositório apagado e recriado com o mesmo nome não herda a confiança). A confiança é no repositório inteiro. Ver o [ADR 0014](../../adr/0014-aviso-do-pipeline-por-oidc.md). O `X-Project-Id` é opcional (fase 4, história 03): sem ele, o aviso vale só para um repositório **já confirmado** pelo número, em exatamente um projeto ativo; um cadastro só por nome nunca conta, porque qualquer admin pode cadastrar o nome de um repositório alheio. O primeiro aviso de cada repositório leva o projeto, e a action `notify-deploy` traz o endereço oficial da API embutido (a entrada `url` e a variável `ENV_API_URL` o substituem). Ver o [ADR 0015](../../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md).
2. **Leitura nativa**: onde a plataforma informa deploys por ambiente (GitHub, GitLab e Azure têm), o adaptador lê direto, por webhook e/ou consulta periódica, sem editar pipeline. Quando as duas entradas trazem o mesmo deploy, vale uma só observação (chave de deduplicação), com preferência pelo aviso do pipeline por ser explícito.

Para tarefas: o adaptador busca o ticket quando a pessoa digita ou escolhe a chave, e atualiza título e status por webhook ou consulta periódica.

**Mecanismo de agendamento**: a API hoje não tem tarefas agendadas e a spec da Fase 1 evitou isso de propósito. A consulta periódica e a liberação automática precisam de alguma. Fica ao critério de quem implementar, com a restrição: **sem infraestrutura nova obrigatória** (nada de fila externa) e segura com mais de uma instância da API rodando (por exemplo, trava no próprio Postgres). Webhooks e o aviso do pipeline não dependem disso.

### 5.4 Valor detectado × valor manual
Mantém o princípio da Fase 1 (§6): cada dado editável guarda a origem.
- Valor detectado é guardado à parte e **nunca sobrescreve** um valor manual.
- A tela mostra os dois quando divergem, com a ação **Restaurar** (volta ao detectado e passa a origem para a integração). Editar à mão passa a origem para `manual`.
- Na Fase 1 a origem era sempre `manual`; agora há também as origens da §6.

## 6. Vocabulário neutro e mudanças no modelo

Levantamento do que carrega nome de marca hoje e a proposta de troca. Como não há dados reais, a migração renomeia e converte sem preservar legado.

| Hoje | Onde | Vira **(proposta)** | Por quê |
|---|---|---|---|
| `Origin = manual \| github \| jira` | Prisma, `shared`, testes | `manual \| code \| tracker \| pipeline` | A origem diz o **tipo** da fonte; qual plataforma é descoberto pela conexão. O rótulo na tela ("GitHub", "Jira", "Pipeline") vem do registro de provedores |
| `Environment.githubEnvironment` | Prisma, API, `shared`, Configurações, drawer | `pipelineEnvironment` | É o nome do ambiente **como o pipeline ou a plataforma o chama** (GitHub *environment*, GitLab *environment*, Azure *environment*, nome enviado no aviso) |
| `Environment.ticketJiraStatus` e `ticket.jiraStatus` | Prisma, API, `shared`, EditForm | `ticketStatus` (o nome exato, como a plataforma o escreve) | Não há categoria neutra: a tela e as regras usam o nome real do status (§8) |
| `Service.repository` (texto livre) | Prisma, Configurações | referência estruturada: conexão, id externo e URL | Permite ler deploys e PRs; o texto livre não serve |
| Rótulo "Status no Jira" | `EditForm` e designs | "Status do ticket" | Neutro |
| Rótulo "GitHub environment" | Configurações, designs | "Ambiente no pipeline" | Neutro |
| `OriginTag` (Jira, GitHub, Manual) | `COMPONENTS.md`, front | Rótulo vindo do registro de provedores | Qualquer plataforma |
| "Pull request" | Spec e design | Termo vem do adaptador: *Pull request*, *Merge request*, *Pull request* (Azure) | GitLab usa "merge request" |
| Regex padrão do ticket `[A-Z]+-\d+` | `Project.ticketRegex` | Padrão **por plataforma de tarefas**, editável por projeto | É formato do Jira. Azure Boards usa número com `AB#`; Taiga usa `#123` ou prefixo do projeto. A regra de consistência de branches depende disso |
| Chave do ticket como texto | `ticketKey` | Continua texto, mas validada pelo adaptador | Jira `ABC-12`, Taiga e Azure numéricos |
| Texto em docs e designs: "Cruza GitHub e Jira…" | `DESIGN.md`, spec da Fase 1 | Reescrever sem marca, citando as plataformas como exemplos | Anti-objetivo 1 |

Entidades novas (campos a definir pelo plano de cada história):
`Connection`, `ProjectConnection` (ou colunas em `Project`), `DeployObservation`, `IngestToken`, e `AutomationRule`. Todas com **RLS ligado**, filtro por equipe e teste de isolamento.

Efeito colateral a conferir **(proposta)**: no GitLab os *environments* têm nomes livres e há *groups* e subgrupos; no Azure DevOps o repositório mora em *organização > projeto*; no Bitbucket em *workspace*. O endereço base e a referência de repositório precisam aguentar essas camadas sem o núcleo saber delas. Cada adaptador define o formato do `externalId`.

## 7. Telas

Referência visual: `docs/design/screens/*.html`. Onde esta spec divergir do design, vale a spec.

| Tela | Mudança na Fase 2 |
|---|---|
| Configurações > **Conexões** (nova, equipe) | Lista de conexões, estado de cada uma, "Nova conexão" (plataforma, nome, endereço base, token), testar conexão, remover |
| Configurações > Projeto | Escolher a conexão de código e a de tarefas |
| Configurações > Ambientes | Ambiente no pipeline; **Importar da plataforma** |
| Configurações > Serviços | Escolher o repositório da conexão; importar |
| Configurações > Regras | Status do ticket que liberam o ambiente, automações (status automático, ticket pela branch e Dev pelo ticket, que se ligam e desligam), liberação automática |
| Configurações > Aviso do pipeline | Token de ingestão (mostrado uma vez), trechos prontos por plataforma |
| Board e drawer | Indicador de sync, erro de sync, origem de cada dado, PR/MR, Restaurar. Para admin, "Atualizar o board" confere PRs, deploys e tickets e diz o que liberou e o que falhou (história 28) |
| Reservar e o ticket no modal | Busca de ticket na ferramenta da empresa (digitação continua possível) |
| Estados | Vazio com "Importar"; erro de sync |
| Sem permissão | Continua sem "Pedir acesso" (fora do escopo) |

Telas novas ou alteradas passam por design antes do código, como na Fase 1.

## 8. Regras de negócio

### Status exibido
Continua a ordem da Fase 1: bloqueio aberto → bloqueado; reserva ativa → reservado; senão o campo `uso`. **Nenhuma automação mexe em reserva ou bloqueio.**

### Status automático **(proposta)**
- Um deploy observado de branch **fora da base do serviço**, num ambiente **livre**, passa o `uso` para "em uso", com origem da integração e evento no histórico. Deploy na base só atualiza branch e data: é o ambiente voltando ao neutro, não alguém usando (chore 12 da fase 2).
- Se o ambiente está **reservado** ou **bloqueado**, o deploy só atualiza branches e datas; não muda o status.
- Com **reserva aberta**, o deploy também não preenche o ticket pela branch. O reservado mostra um aviso, que quem reservou ou um admin responde com "Está em uso" ou "Foi engano"; sem resposta, a reserva vencida deixa o ambiente "em uso" (história 25; fase 1, §7). Sob bloqueio não há aviso nem ticket pela branch enquanto houver reserva por baixo; o aviso aparece ao desbloquear.
- Se o ambiente está "em uso" por edição **manual**, o deploy atualiza branches e datas; o `uso` manual permanece.

**Liga/desliga (história 26, decidido em 2026-12-11 e 2026-12-26).** Três automações vêm ligadas por padrão e o admin pode desligar cada uma, por projeto: (1) o deploy passar o ambiente livre a "em uso"; (2) preencher o ticket pela branch, no deploy, no "Usar" e no fim de uma reserva com deploy sem resposta; (3) o Dev acompanhar o responsável do ticket. Desligar vale dali em diante e não desfaz nada. Com a terceira desligada, o responsável continua sendo lido e aparece ao lado do Dev, com "Restaurar". O ticket pela branch, ligado ou não, só entra em ambiente que não está livre. A primeira opção fala só do ambiente **livre**: um reservado cuja reserva vence com deploy sem resposta continua passando a "em uso" (história 25).

### Status do ticket: os nomes de cada plataforma
O .env **não traduz** status para categorias neutras. Mostra e guarda o nome exato que a plataforma usa (Jira: `Em teste`; Taiga: `Ready for test`; Azure Boards: `Resolved`), para a pessoa reconhecer. As regras também falam em nomes reais: o admin escolhe, numa lista que o adaptador traz da plataforma (chips de múltipla escolha, como já previsto no design), os status que disparam cada automação.

Consequência a tratar: o nome pode ser renomeado ou removido na plataforma. Nesse caso a regra mostra o aviso "status não encontrado" e **não dispara** até o admin corrigir. Plataformas com status por projeto (Jira, Taiga) listam os do projeto escolhido.

### Liberação automática **(proposta)**
Desligada por padrão, por projeto. Gatilhos que o admin pode ligar, cada um separado:
- o ticket do ambiente passa a um dos **status escolhidos** pelo admin na regra (por exemplo `Concluído` no Jira ou `Closed` no Taiga);
- o pull/merge request ligado ao ticket é mesclado na branch base.

Liberar automaticamente faz o mesmo que "Liberar" da Fase 1 (limpa ticket, Dev e QA, preserva branches), com evento de origem `tracker` (status do ticket) ou `code` (PR mesclado; o merge vem da plataforma de código, não do pipeline). Só admin altera essas regras (2026-12-10). **Só atinge ambiente "em uso"**; reservado exige liberar à mão. Divergências ou dúvida (ticket sem correspondência clara) **não liberam**: viram aviso na tela.

**Base reimplantada (2026-12-23, história 28, [ADR 0017](../../adr/0017-liberacao-pelo-pr-lembra-a-branch-de-feature.md)):** cada serviço do ambiente guarda a última branch fora da base que um deploy colocou nele. Se o serviço mostra a base vinda de um deploy, a regra do merge confere o PR da branch guardada; a base digitada à mão vale como está. O ambiente só é liberado quando **todos** os PRs conferidos foram mesclados, então um serviço que voltou para a base sem merge o segura. A branch guardada some quando o ambiente fica livre e quando a base é deployada num ambiente livre. Consequência aceita: testar a base no mesmo ambiente depois do merge pode vê-lo liberado durante o teste.

**Sob demanda (2026-12-23, história 28):** além do relógio (a cada 60 s por padrão para o merge), o admin dispara a conferência pelo "Atualizar o board" (deploys, regra do merge e tickets, nessa ordem; a regra do merge não roda sem os deploys lidos) e pelo "Atualizar agora" da aba Código (as duas primeiras). Cada leitura falha sozinha e a tela diz quais não foram conferidas. A resposta sai em até 90 s; o que não terminar continua no servidor. Vale o espaçamento mínimo de 30 s por leitura.

### Consistência de branches
Vale a regra da Fase 1 (§7 da spec da Fase 1, atualizada em 2026-12-01): duas branches combinam se têm o mesmo nome ou o mesmo código de ticket, e **um serviço na própria branch base é neutro**: nunca diverge e conta como alinhado. Três serviços no mesmo ticket e um na `main` dão `✓ 4/4`; só diverge quem está numa branch que não é a base e não combina com o grupo. Duas branches de feature com nomes diferentes e sem ticket em comum continuam divergentes: a base só é neutra diante de uma branch com nome próprio (com ou sem ticket).

Na Fase 2 isso pesa mais, porque as branches passam a chegar sozinhas: a branch base de cada serviço vem do **padrão do repositório** na plataforma (`main`, `master`, `develop`...), e o código do ticket vem da regex do projeto, cujo padrão depende da plataforma de tarefas (§6). O ajuste de `analisarBranches` ainda está pendente em `docs/backlog/pendencias.md` e **entra antes** da primeira integração que alimente branches.

**Atualização (2026-12-09):** a branch base de cada serviço passa a ser uma **lista**; o serviço em qualquer uma delas é neutro. A regra "o serviço na própria base nunca diverge" vale para todas. Ver [ADR 0007](../../adr/0007-varias-branches-base-por-servico.md) e a história 22.

### Importação **(proposta)**
Ao conectar, o .env **sugere** repositórios (viram serviços; branch base = padrão do repositório) e ambientes da plataforma (viram ambientes, tipo a escolher). **Nada é criado sem confirmação**, e respeita o limite de 50 ambientes ativos por projeto.

## 9. Ordem de entrega e histórias

As histórias nascem do plano da Fase 2 em `docs/backlog/fase-2/`, uma por vez, cada uma com seu plano. Esboço da sequência **(proposta)**:

1. **Neutralização**: renomear o modelo e a interface (§6) sem criar integração. Pronta para entrar antes de qualquer publicação.
2. **Conexões**: entidade, cadastro cifrado, tela, teste de conexão.
3. **Aviso do pipeline**: rota, token de ingestão, observações, regras de detecção, trechos por plataforma.
4. **Adaptador GitHub** (código): leitura nativa de deploys, repositórios, ambientes, PRs.
5. **Adaptador Jira** (tarefas): busca, ticket, status (nomes exatos) e busca.
6. **Regras**: status automático, status que disparam a liberação, liberação automática.
7. **Importação** de ambientes e serviços.
8. **Sync na interface**: indicador, erro, Restaurar.
9. Adaptadores seguintes, um por história: **GitLab**, **Azure DevOps** (Repos e Boards), **Bitbucket**, **Taiga**.

A cada adaptador novo, rodar o teste de varredura de marcas e conferir se o núcleo precisou mudar. Se precisou, a história registra o que vazou.

## 10. Relação com as histórias abertas da Fase 1

Constatação importante: as histórias **09 (Reservar e liberar), 10 (Bloquear e desbloquear) e 11 (Histórico)** da Fase 1 **ainda não foram feitas**, assim como 12 (Publicação), 16, 19, 20 e 21.

Elas importam para a Fase 2 porque:
- a liberação automática (§8) reaproveita "Liberar" (09);
- o status automático depende de reserva e bloqueio existirem para respeitá-los (09, 10);
- todo o rastro das automações aparece no Histórico (11).

Por isso, os itens 6 e 8 da §9 só começam depois de 09, 10 e 11. Os itens 1 a 5 e 7 não dependem delas e vão antes.

**Decidido (2026-12-01):**
- **Ordem:** neutralizar e integrar primeiro (itens 1 a 5 e 7 da §9); 09, 10 e 11 da Fase 1 entram no meio, antes dos itens 6 e 8.
- **Publicação (12):** depois da Fase 2, assim as renomeações da §6 acontecem sem dados reais em produção. As demais histórias abertas da Fase 1 (16, 19, 20, 21) seguem em `fase-1/` e são encaixadas depois, conforme a `pendencias.md`.

## 11. Segurança

| Risco | Medida |
|---|---|
| Token de plataforma vazado | Cifrado em repouso (AES-256-GCM) com chave em variável de ambiente (`CONNECTION_ENCRYPTION_KEY`), com identificador de versão da chave para rotação; nunca devolvido pela API; nunca em log; mascarado na tela depois de salvo |
| Permissão demais no token | Documentar o escopo **mínimo e somente leitura** por plataforma; a tela de conexão avisa se o token tem permissão de escrita, quando o adaptador consegue saber |
| Aviso do pipeline forjado | Token de ingestão por projeto, guardado como hash, ou o JWT de um repositório autorizado pelo admin naquele projeto (assinatura, emissor, audiência e validade conferidos; ver §5.3), só escreve observações; as observações mudam só branch e data dos serviços no automático, nunca um valor manual, uso, reserva ou bloqueio (decidido em 2026-12-08, história 10); limite de requisições; opcionalmente assinatura HMAC do corpo |
| Webhook forjado | Verificar a assinatura própria de cada plataforma antes de aceitar; rota sem autenticação por sessão |
| SSRF por endereço base self-hosted | Validar o endereço: só `https`, bloquear loopback, link-local e endereços de metadados de nuvem; faixas privadas apenas com opt-in explícito da instalação |
| Dados de uma equipe vistos por outra | Toda tabela nova com RLS, filtro por equipe e teste de isolamento; conexões nunca cruzam equipes |
| Dados externos hostis (título de ticket, nome de branch) | Tratados como texto, nunca como HTML; limite de tamanho; `dangerouslySetInnerHTML` continua proibido |
| Falha de plataforma derrubar o app | Chamadas com tempo limite, nova tentativa com espera e disjuntor por conexão; o board continua com os últimos dados |
| Abuso do limite de requisições da plataforma | Respeitar os cabeçalhos de limite; conexão passa para "limite atingido" e retoma sozinha |
| Automação errada liberando trabalho de alguém | Liberação automática desligada por padrão; só atinge "em uso"; sempre com evento no histórico |
| Segredo no repositório público | Secret scanning e `gitleaks` da Fase 1; chaves de teste só fictícias |

## 12. Erros
- A API responde com código e mensagem em português, como na Fase 1.
- Falha de conexão aparece **na conexão** (estado e última verificação) e no board (erro de sync), sem esconder o último dado bom.
- A integração nunca bloqueia a operação manual: se a plataforma cai, reservar, editar e bloquear continuam funcionando.

## 13. Fluxo de desenvolvimento
Igual ao da Fase 1: `CLAUDE.md`, uma história por vez, plano aprovado antes do código, TDD, portões, revisor no fim. Os planos das histórias ficam em `docs/backlog/fase-2/`; o roteiro e as convenções da Fase 2 serão criados junto com a primeira história.

## 14. Fica a critério de quem implementar
Nomes de rotas, formato interno das observações, mecanismo de agendamento (§5.3), formato do `externalId` de cada plataforma, organização dos módulos de adaptadores, bibliotecas de cliente de cada plataforma (preferir `fetch` simples a SDKs pesados quando bastar), detalhes do esquema Prisma e divisão fina em histórias.

## 15. Pendências desta spec
- ~~Confirmar o significado de *white label*~~ (confirmado: só neutralidade de ferramentas).
- ~~Decidir o momento de 09, 10, 11 e da publicação~~ (decidido, §10).
- Aprovar a lista de mudanças de vocabulário (§6) e as regras da §8.
- Atualizar a spec da Fase 1 no ponto em que ela diz que a Fase 2 "fica para depois" (§2) e o §12, que passa a ser tratado aqui.
