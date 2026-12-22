# ADR 0014 — Aviso do pipeline autenticado pela identidade do GitHub Actions (OIDC)

**Estado:** aceita (aprovada com o plano da [fase 4 · 02](../backlog/fase-4/02-aviso-do-pipeline-por-oidc.md) em 2026-12-21) · **Data:** 2026-12-21 · **Spec:** [fase 2](../superpowers/specs/2026-12-01-env-fase2-design.md), §5.3 e §11 · **Relacionada:** [ADR 0013](0013-equipes-abertas.md) (equipes abertas: por isso o projeto vai na chamada)

## Contexto

O aviso do pipeline (`POST /ingest/deploys`) se autentica com um token de ingestão por projeto (`envp_…`): a empresa o guarda num segredo do pipeline, e ele não expira. Quem o vaza dá a qualquer um o poder de gravar avisos, e trocá-lo exige mexer no segredo de cada repositório. O GitHub Actions emite, para cada job, um JWT assinado (OIDC) que diz de qual repositório ele vem, e a action `notify-deploy` pode pedi-lo sem segredo nenhum.

## Decisões

1. **O token continua; o OIDC é um segundo modo.** A API distingue pelo formato do `Bearer`: `envp_…` segue o caminho de hoje; três partes base64url seguem o novo. Nenhuma empresa precisa migrar, e as plataformas sem OIDC no escopo (GitLab, Bitbucket, Azure) seguem com o token.
2. **O admin autoriza repositórios por projeto, escrevendo `dono/nome` no painel.** Nada é deduzido dos serviços. Até 10 por projeto.
3. **O projeto vem na chamada (`X-Project-Id`), não do JWT.** *(Alterada pelo [ADR 0015](0015-action-com-endereco-embutido-e-projeto-opcional.md): o cabeçalho passou a ser opcional, só para repositório já confirmado.)* O JWT só diz o repositório. Um repositório pode estar cadastrado em mais de um projeto, de equipes diferentes, e só vale o cadastro do projeto que o workflow cita. Isso evita que um admin cadastre um repositório alheio (sobretudo público) para capturar ou bloquear os avisos dele.
4. **A audiência é `PUBLIC_API_URL`**, nunca derivada do `Host`. Cada instalação tem a sua, então um JWT não vale em outra. Sem `PUBLIC_API_URL` o modo fica indisponível.
5. **Os números mandam depois do primeiro uso.** O `repository_id` e o `repository_owner_id` do JWT são gravados no primeiro aviso válido e passam a ser o que vale: repositório recriado com o mesmo nome não herda a confiança e um renomeado continua valendo. Até o primeiro uso, vale o nome.
6. **O verificador é um adaptador** (`adapters/github/`), atrás da porta neutra `PipelineIdentityVerifier`. O núcleo e o `web` não conhecem o emissor, as chaves nem os nomes dos claims.
7. **A confiança é no repositório inteiro.** Restringir por branch, `environment` ou workflow, e comparar `ref`/`sha` do JWT com o corpo, ficam fora: um deploy manual ou por workflow reutilizável legitimamente publica outra branch ou commit que os do JWT.

## Alternativas descartadas

- **Trocar o token pelo OIDC:** quebraria quem usa a v2 da action e as outras plataformas.
- **Repositório único no .env inteiro** (sem `X-Project-Id`): o cadastro de uma equipe capturaria os avisos de quem usa o mesmo repositório.
- **Resolver os números ao cadastrar, pela API do GitHub:** não funciona para repositório privado sem conexão de código e custa uma chamada externa por cadastro.
- **Reaproveitar o repositório dos serviços do projeto:** o campo guarda `dono/nome` ou o id, sem garantia de formato; e o cadastro explícito foi a escolha do usuário.
- **Audiência fixa (`dotenv`):** um JWT pedido para uma instalação valeria em outra.

## Riscos e limites

- Até o primeiro uso, a confiança é pelo nome (só quem controla o dono consegue um JWT com esse nome).
- Qualquer workflow do repositório, de qualquer branch, avisa o projeto. O painel e a documentação dizem isso.
- A API depende de alcançar `token.actions.githubusercontent.com` (saída https) para validar; as chaves ficam em cache por instância, e o `jose` não as busca de novo antes de 30 s. Falha ao buscá-las é 500 (a action tenta de novo), nunca 401.
- GitHub Enterprise Server fica fora (emissor e chaves próprios).
- PRs de fork não recebem o JWT do GitHub; a action falha com a explicação.
