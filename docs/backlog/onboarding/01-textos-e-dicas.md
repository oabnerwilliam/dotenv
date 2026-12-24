# 01 — Textos e dicas nas telas

**Estado:** a implementar (plano aprovado em 2026-12-23) · **Branch:** `feat/onb-01-textos-e-dicas` · **Depende de:** fase 2, 29 (reorganiza a página Regras) · **Spec:** [onboarding](../../superpowers/specs/2026-12-23-onboarding-design.md), "01 · Textos e dicas" · **Tela:** várias alteradas · **Pedido do usuário em 2026-12-23**

Como quem chega ao app, quero que cada tela diga o que é aquilo, o que vem antes e como criar o token, para configurar sem pedir ajuda.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, com TDD; o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** ajuda nas telas, passo a passo dos tokens e conexão testada ao salvar.

**Arquitetura:** o que é específico de plataforma vai no registro de provedores da API e chega por `ProviderInfo`. Os conceitos do app ficam num módulo de textos do front, mostrados por um "?" (`HelpPopover`). A API testa o token ao salvar.

**Tecnologias:** zod (`shared`), NestJS, React, `radix-ui` (Popover, já instalado), Vitest, Jest, Playwright.

### Restrições globais

- Nome de plataforma só em `apps/api/src/adapters/` (`neutralidade.test.ts` varre também `docs/design`). No resto: "plataforma de código" e "gerenciador de tarefas".
- Nos textos novos o app se chama "dotenv". Não renomear o que já existe.
- O essencial fica visível; o "?" é para conceito. Nada só no passar do mouse.
- Alvos ≥ 44px, só tokens, teclado completo, 375px, pt-BR.

### Foco da revisão

1. Membro na página Regras: o `fieldset disabled` não pode desativar os botões "?" (tarefa 5).
2. "?" dentro de um modal: Esc fecha só a ajuda (tarefa 5).
3. Editar conexão com os dois campos vazios mantém o token; só um preenchido é erro, e nada é enviado (tarefa 4).
4. E-mail ou token colados com espaço ou quebra de linha nas pontas funcionam (tarefa 2).
5. Plataforma fora do ar ao salvar: a conexão é salva como "Ainda não testada", sem erro no modal (tarefa 3).

### Tarefa 0 — Conferir as permissões com um token real (passo do usuário)

- [ ] O usuário cria um token *fine-grained* com leitura em Metadata, Deployments, Pull requests e Actions, e o cola no app local (nunca no chat nem em arquivo).
- [ ] Conferir: "Testar" dá "Conectada"; importar serviços lista os repositórios; importar ambientes lista os ambientes; a leitura de deploys e a de PR não dão "Sem acesso".
- [ ] Anotar aqui o resultado. Se faltar ou sobrar permissão, ajustar a lista da tarefa 2 antes de seguir.

### Tarefa 1 — Telas

- [ ] Alterar em `docs/design/screens/`: `App-Conexao-Nova`, `-Editar`, `App-Conexoes`, `-Vazio`, `App-Projeto-Config`, `App-Config-Servico-Novo`, `App-Config-Vazio`, `App-Config-Regras-Liberacao`, `App-Config-Aviso`, `App-Config-Leitura`, `App-Board-Vazio`, `App-Projetos-Vazio`; criar `App-Ajuda-Aberta.html` (o "?" aberto, desktop e 375px). Textos: os da seção "Textos" abaixo, com plataformas fictícias.
- [ ] Atualizar `COMPONENTS.md` (`HelpPopover`) e `SCREENS.md`.
- [ ] **Aprovação do usuário** antes do código.
- [ ] Commit: `docs(design): ajuda nas telas e passo a passo do token`

### Tarefa 2 — Contrato e registro

**Arquivos:** `packages/shared/src/connections.ts`, `apps/api/src/adapters/registry.ts`; `apps/api/test/support/fake-providers.ts` e `apps/web/src/test/connections.ts` (trocar `tokenHint`). Testes: `packages/shared/src/__tests__/connections.test.ts`.

**Produz** (`tokenHint` sai):

```ts
credentialFieldSchema = z.object({ name: z.string(), label: z.string(), secret: z.boolean() });
tokenSetupSchema = z.object({
  steps: z.array(z.string()),
  note: z.string().nullable(),
  link: z.object({ label: z.string(), url: z.url(), onlyWithoutBaseUrl: z.boolean() }).nullable(),
});
// em providerInfoSchema: credentialFields: z.array(credentialFieldSchema).min(1), tokenSetup: tokenSetupSchema.nullable()

// Um campo: o valor aparado. Vários: aparados e juntados com ':'.
// Todos vazios: ''. Só alguns vazios: null.
joinCredential(values: readonly string[]): string | null
```

**Conteúdo do registro** (`credentialFields`: código, um campo `token` "Token de acesso", secreto; tarefas, `email` "E-mail da conta" e `token` "Token de API", secreto):

| | Plataforma de código | Gerenciador de tarefas |
|---|---|---|
| Passos | 1. Abra a criação do token (o link já marca as permissões). 2. Em "Resource owner", escolha a organização dona dos repositórios. 3. Em "Repository access", escolha os repositórios do projeto. 4. Confira as permissões de leitura: Metadata, Deployments, Pull requests e Actions. 5. Gere, copie e cole abaixo. | 1. Em "Endereço base", informe o seu site: `https://suaempresa.atlassian.net`. 2. Abra a página de tokens da sua conta Atlassian. 3. Clique em "Create API token" (não use "with scopes": o dotenv não atende). 4. Dê um nome, escolha a validade (até um ano) e copie o token. 5. Cole abaixo o e-mail da conta e o token. |
| Nota | Se a organização exigir aprovação, o token só lê os repositórios depois que um admin aprovar. Ele vence na data que você escolher. | Não há permissões para marcar: o token vale o mesmo que a sua conta, que precisa enxergar o projeto. Quando vencer, crie outro e edite a conexão. |
| Link | "Criar token no GitHub", `https://github.com/settings/personal-access-tokens/new?name=dotenv&metadata=read&deployments=read&pull_requests=read&actions=read`, `onlyWithoutBaseUrl: true` | "Abrir os tokens da conta Atlassian", `https://id.atlassian.com/manage-profile/security/api-tokens`, `onlyWithoutBaseUrl: false` |

- [ ] Testes (falhando): `joinCredential(['  a@acme.example\n', ' x ']) === 'a@acme.example:x'`; `['', ''] → ''`; `['a', ''] → null`; `[' t '] → 't'`; o schema recusa `credentialFields: []`.
- [ ] Implementar; testes em PASS.
- [ ] Commit: `feat(shared): passo a passo do token e campos da credencial por plataforma`

### Tarefa 3 — API testa ao salvar

**Arquivos:** `apps/api/src/connections/connections.service.ts`. Testes: `apps/api/test/connections.int-spec.ts`.

**Produz:** `create` e `update` devolvem a conexão já com o estado do teste. Testa ao criar, ao trocar o token e ao trocar o endereço. Extrair de `test()` um método privado usado pelos três; fora de `test()`, falha de comunicação mantém `unchecked` e não vira erro. Plataforma sem adaptador fica `unchecked`. O teste roda depois da transação (nunca com a equipe travada).

- [ ] Testes (falhando): criar com token bom → `state: 'ok'` e `lastCheckedAt`; token recusado → `'invalid_credential'`, conexão salva; adaptador que lança ou estoura o prazo → 201 e `'unchecked'`; editar só o nome não chama o adaptador e mantém o estado; trocar o token testa de novo. Ajustar os testes que esperavam `unchecked` depois de criar.
- [ ] Implementar; `pnpm --filter @env/api test connections` em PASS.
- [ ] Commit: `feat(api): testar a conexão ao salvar`

### Tarefa 4 — Modal de conexão

**Arquivos:** `features/connections/ConnectionModal.tsx`, criar `TokenGuide.tsx` e `CredentialFields.tsx`. Testes: `features/connections/__tests__/ConnectionsPage.test.tsx`.

**Consome:** `ProviderInfo.credentialFields`, `tokenSetup`, `joinCredential`. O envio continua mandando `token`.

- `TokenGuide`: lista numerada, nota e link (`target="_blank"`, `rel="noreferrer"`), acima dos campos. Ao criar, aberto; ao editar, dentro de um `<details>` "Como criar um token" (`summary` com 44px).
- O link com `onlyWithoutBaseUrl` some quando há endereço base digitado.
- Dica fixa: "O token fica cifrado e nunca é mostrado depois." Ao editar: "Deixe em branco para manter o token salvo."
- `sendingText`: "Criando e testando a conexão…" e "Salvando e testando a conexão…".

- [ ] Testes (falhando): passos e link da plataforma escolhida; trocar de plataforma troca os campos e limpa o digitado; dois campos viram `token: 'a@acme.example:x'`; editar com os dois vazios não manda `token`; só um preenchido mostra "Preencha os dois campos ou deixe os dois em branco." e não envia; link some com endereço base.
- [ ] Implementar; testes em PASS.
- [ ] Commit: `feat(web): passo a passo do token e campos separados`

### Tarefa 5 — Componente de ajuda

**Arquivos:** criar `components/ui/HelpPopover.tsx` e `features/help/concepts.ts`; `app/layout/PageHeader.tsx` e `features/settings/SettingsPanel.tsx`. Testes: `components/ui/__tests__/HelpPopover.test.tsx`.

**Produz** (a história 02 reaproveita):

```ts
HelpPopover({ concept }: { concept: ConceptId })   // gatilho 44×44 (CircleHelp), nome = a pergunta
CONCEPTS: Record<ConceptId, { question: string; answer: string }>
// PageHeader ganha `help?: ReactNode`, ao lado do h1 (fora dele)
// SettingsPanel ganha `help?: ConceptId` e `intro?: string`
```

Dentro de `fieldset disabled`, o gatilho precisa continuar ativo: ficar no `legend` (os filhos do primeiro `legend` não são desativados) ou fora do `fieldset`. Nunca dentro de um `label`.

- [ ] Testes (falhando): abre com Enter e com clique, mostra a resposta; Esc fecha e o foco volta ao gatilho; dentro de um `Modal`, o primeiro Esc fecha só a ajuda; na página Regras, um membro abre a ajuda.
- [ ] Implementar; testes em PASS.
- [ ] Commit: `feat(web): ajuda dos conceitos`

### Tarefa 6 — Textos nas telas

**Arquivos:** `pages/HomePage.tsx`, `features/connections/ConnectionsPage.tsx`, `features/projects/ProjectPanel.tsx`, `features/settings/` (`ServicesPanel`, `EnvironmentsPanel`, `ServiceModal`, `EnvironmentModal`, seções de Regras da história 29), `features/pipeline-notice/` (os dois painéis), `features/board/BoardStates.tsx` e `BoardPage.tsx`. Testes: nos `__tests__` de cada pasta.

`BoardEmpty` passa a receber `hasServices: boolean`: sem serviços, o texto é "Primeiro cadastre os serviços do projeto {name}; depois os ambientes." e o botão é "Cadastrar serviços".

- [ ] Testes (falhando): cada texto da seção abaixo na sua tela; o início sem projeto mostra o link "Conectar plataformas" para admin e "Peça a um admin para conectar as plataformas." para membro; board vazio com e sem serviços.
- [ ] Implementar; testes em PASS.
- [ ] Commit: `feat(web): explicações nas telas`

### Tarefa 7 — Ponta a ponta e entrega

- [ ] `e2e/connections.spec.ts`: criar conexão pelos dois campos, ver o estado depois de salvar e passar o axe com a ajuda aberta.
- [ ] `pnpm gates --all` (mudou `shared`); navegador em desktop e 375px, só teclado, capturas em `test-results/homologacao/`.
- [ ] Revisor, backlog e PR.

## Textos

**Visíveis nas telas**

| Tela | Texto |
|---|---|
| Início sem projeto | "Comece conectando a plataforma de código em Equipe > Conexões. Depois crie um projeto para organizar os ambientes." |
| Conexões (acrescentar) | "Depois de criar, escolha a conexão em cada projeto, em Configurações > Projeto." |
| Projeto | "As conexões escolhidas aqui dizem de onde vêm os deploys e os tickets. Sem a de código, nada é lido sozinho." |
| Serviços | "Cadastre um serviço para cada aplicação publicada nos ambientes. Com o repositório preenchido, o dotenv lê os deploys dele." |
| Ambientes | "Cadastre os ambientes de teste da equipe. Para importar da plataforma, os serviços precisam ter repositório." |
| Regras | "As regras valem para este projeto. As de liberação automática vêm desligadas." |
| Aviso do pipeline (acrescentar) | "Use o aviso se a plataforma de código não registra os seus deploys." |
| Leituras | "O que o dotenv leu das plataformas, e quando. É o primeiro lugar a olhar quando o board não atualiza." |

**Ajuda ("?")**

| `ConceptId` | Pergunta | Resposta |
|---|---|---|
| `projeto` | O que é um projeto? | Um produto ou sistema da equipe. Cada projeto tem o seu board, os seus serviços, ambientes e regras. |
| `servico` | O que é um serviço? | Uma aplicação do projeto publicada nos ambientes, como o front e a API. Cada ambiente mostra qual branch de cada serviço está nele. |
| `ambiente` | O que é um ambiente? | Um endereço onde a equipe testa antes da produção. No board, cada ambiente é um card. |
| `conexao` | O que é uma conexão? | O acesso, só de leitura, do dotenv a uma plataforma. É da equipe: crie uma vez e escolha em cada projeto. |
| `branch-base` | O que é a branch base? | A branch principal do serviço, como `main`. Um serviço nela é neutro: não conta como divergência. |
| `consistencia` | O que é a consistência de branches? | Avisa quando os serviços de um ambiente estão em branches que não combinam (nome ou código de ticket diferentes). Serviço na branch base nunca diverge. Vem ligada; só avisa, não impede nada. |
| `padrao-ticket` | Para que serve o padrão do ticket? | É como o dotenv acha o código do ticket no nome da branch. Se o seu é como `ACME-12`, o padrão que vem serve. |
| `prazo` | O que é o prazo padrão? | O prazo que já vem escolhido ao reservar; dá para trocar. Vencido, o ambiente volta a ficar livre. |
| `liberar-por-status` | O que é liberar pelo status? | Libera o ambiente em uso quando o ticket passa para um dos status escolhidos. Vem desligada: ligada, o ambiente fica livre sem ninguém clicar. |
| `liberar-por-merge` | O que é liberar pelo merge? | Libera o ambiente em uso quando os pull requests (ou merge requests) dos serviços fora da base foram mesclados. Vem desligada. |
| `ambiente-no-pipeline` | O que é o ambiente no pipeline? | O nome que a plataforma de código usa para este ambiente. Preencha se for diferente do nome daqui: é assim que um deploy chega ao card certo. |
| `deploys` | Como o board fica sabendo de um deploy? | Lendo os deploys da plataforma de código (Leituras das conexões) ou recebendo um aviso do seu pipeline (Aviso do pipeline). |
| `status` | O que significa cada status? | Livre: ninguém usando. Reservado: alguém guardou por um prazo. Em uso: há trabalho publicado nele. Bloqueado: fora de uso por problema ou manutenção. |

Onde fica cada "?": `projeto` (início e Projeto), `conexao` (Conexões), `servico` (Serviços), `branch-base` (modal de serviço), `ambiente` (Ambientes), `ambiente-no-pipeline` (modal de ambiente), `consistencia`, `padrao-ticket`, `prazo`, `liberar-por-status`, `liberar-por-merge` (Regras), `deploys` (Aviso e Leituras), `status` (título do Board).
