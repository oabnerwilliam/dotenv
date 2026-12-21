# 02 — Aviso do pipeline por identidade do GitHub Actions (OIDC)

**Estado:** concluída em 2026-12-21 (parte B: [dotenv-actions#2](https://github.com/oabnerwilliam/dotenv-actions/pull/2); parte A: este repositório; falta publicar a tag `v2.1.0` da action, com o aval do usuário) · **Branch:** `feat/f4-02-aviso-por-oidc` (neste repositório) e `feat/oidc` (em `dotenv-actions`) · **Depende de:** fase 2: 05 e 10 · **Spec:** fase 2, §5.3 (aviso do pipeline) e §11 (aviso forjado); contexto de isolamento: [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) e [ADR 0013](../../adr/0013-equipes-abertas.md) · **Tela:** alterada (painel "Aviso do pipeline", seção nova) · **ADR:** [0014](../../adr/0014-aviso-do-pipeline-por-oidc.md) · **Origem:** pedido do usuário, 2026-12-21

Como admin de um projeto que publica pelo GitHub Actions, quero que o pipeline avise o .env provando de qual repositório vem, sem guardar nenhum segredo, para não ter token para guardar, trocar nem vazar.

## O que a história faz

Hoje a action `notify-deploy` prova quem é com um token que a empresa guarda num segredo (`ENV_INGEST_TOKEN`). Passa a poder provar quem é com o **JWT do OIDC** que o GitHub assina para cada job: ele diz de qual repositório o job vem. O admin cadastra no painel quais repositórios podem avisar o projeto; a API confere a assinatura do GitHub e aceita o aviso só se o repositório estiver cadastrado **naquele** projeto.

O token continua valendo, sem mudança, para quem prefere ou usa outra plataforma (GitLab, Bitbucket, Azure).

## Como funciona

1. O job pede `permissions: id-token: write`. Sem isso o runner não expõe `ACTIONS_ID_TOKEN_REQUEST_URL` nem `ACTIONS_ID_TOKEN_REQUEST_TOKEN`.
2. A action, sem a entrada `token`, pede o JWT a essa URL com `&audience=<base do .env>` e o envia em `Authorization: Bearer`, mais o cabeçalho `X-Project-Id` com o identificador do projeto (o painel o mostra e o trecho já o traz preenchido).
3. A API reconhece que o valor não é um `envp_…` e o entrega ao verificador da plataforma, que confere assinatura (chaves públicas do GitHub, em cache), emissor, audiência (`PUBLIC_API_URL`), validade e algoritmo (só RS256).
4. A API procura, **dentro do projeto do cabeçalho**, um repositório cadastrado que combine com o JWT. O resto do fluxo (casar ambiente e serviço, gravar, aplicar) é o de hoje.

## Decisões do usuário

1. (2026-12-21) **Conviver com o token.** O OIDC é uma opção nova; a action continua na v2 (sai a v2.1.0, a tag `v2` anda junto).
2. (2026-12-21) **Cadastro explícito.** O admin informa `dono/nome` no painel; nada é deduzido dos serviços do projeto.
3. (2026-12-21) **O workflow cita o projeto** (`X-Project-Id`); o repositório não é único no .env inteiro.
4. (2026-12-21) **A pendência do 409 entra** (tarefa B3): a action repete o aviso quando a API responde 409.
5. (2026-12-21) **A história fica na fase 4**, não na 2: a fase 2 já está cheia. Ela é a 02 da fase 4 (a 01 foi dividida em 01a a 01c); o tema (integração do aviso do pipeline) é diferente do das equipes abertas, e a ligação é só o isolamento entre equipes.

## Decisões técnicas (aprovadas com o plano em 2026-12-21)

- **O projeto vem na chamada, não do JWT.** O JWT diz o repositório, não o projeto, e um mesmo repositório pode estar cadastrado em dois projetos (de equipes diferentes, com as equipes abertas da fase 4). Com `X-Project-Id`, o cadastro de outra equipe nunca captura os avisos de quem usa o repositório: só vale o projeto que o workflow cita. Alternativa descartada: repositório único no .env inteiro, que deixa um admin "ocupar" o repositório alheio (sobretudo público) e roubar ou bloquear os avisos dele.
- **Audiência = `PUBLIC_API_URL`.** Cada instalação do .env tem a sua, então um JWT pedido para uma não vale em outra. Sem `PUBLIC_API_URL` (só em desenvolvimento; em produção ela já é obrigatória) o OIDC fica indisponível e o painel diz isso. Nunca se deriva a audiência do cabeçalho `Host`: quem chama o controla.
- **Identidade pelo número, confirmada no primeiro uso.** O admin digita `dono/nome`; o `repository_id` e o `repository_owner_id` numéricos do JWT são gravados no **primeiro aviso válido** e, dali em diante, só eles valem. Assim um repositório apagado e recriado com o mesmo nome (outro id) não herda a confiança, e um renomeado continua valendo. Limite aceito: até o primeiro uso a confiança é pelo nome (só quem controla o dono `dono/` consegue um JWT com esse nome). A alternativa, resolver os números na API do GitHub ao cadastrar, falha em repositório privado sem conexão e custa uma chamada externa por cadastro.
- **Sem comparar `ref` e `sha` do JWT com o corpo.** Eu havia sugerido comparar; revisei: um deploy disparado à mão (`workflow_dispatch`) ou por um workflow reutilizável legitimamente publica outra branch ou commit que os do JWT, e a comparação recusaria avisos verdadeiros. Fica registrado em `pendencias.md` como "aviso verificado" (marcar na tela quando coincidem).
- **Restrição por branch ou `environment` do GitHub: fora.** A confiança é no repositório inteiro (qualquer workflow dele, inclusive de uma branch de feature). Dito no painel e no ADR.
- **O verificador é um adaptador.** A varredura de neutralidade proíbe marca fora de `apps/api/src/adapters/`; o emissor, o endereço das chaves e os nomes dos claims do GitHub ficam em `adapters/github/`. O núcleo e o `web` só conhecem a porta `PipelineIdentityVerifier` e o texto `dono/nome`.
- **Erros do GitHub não viram 401.** Assinatura, emissor, audiência, prazo e algoritmo ruins viram a mesma resposta `UNAUTHENTICATED` de sempre (sem dizer qual). Falha ao buscar as chaves (rede, resposta estranha) vira 500, como no `TokenVerifier`: a action tenta de novo e ninguém é deslogado por um problema nosso.
- **Entrada limitada.** Cabeçalho `Authorization` acima de 4096 caracteres é recusado antes de qualquer cálculo. O `jose` só busca chaves de novo no máximo a cada 30 s, então `kid` falso em rajada não vira rajada de chamadas ao GitHub.
- **Reconferência na gravação**, como o token: o aviso reconfere, dentro da transação, que o repositório cadastrado ainda existe (e grava o `lastUsedAt` e, no primeiro uso, os números). Remover o repositório no meio de um aviso o desfaz.
- **No máximo 10 repositórios por projeto** (`INGEST_REPOSITORIES_MAX`).
- **GitHub Enterprise Server fica fora**: o emissor e as chaves são os de `github.com`.

## Restrições do projeto (valem para todas as tarefas)

- Marca (GitHub) só em `apps/api/src/adapters/`; o `web`, o `shared`, os testes fora dele e `docs/design` usam "Plataforma A" ou texto neutro.
- Toda tabela nova com RLS ligado na migração; toda consulta filtrada pela equipe; isolamento testado com duas equipes.
- Logs só com ids: nunca JWT, token, `Authorization` nem corpo.
- Schemas de entrada com tamanho máximo; mensagens em pt-BR; erros `{ code, message, fields? }`.
- Testes unitários em `__tests__/` ao lado do arquivo; integração em `apps/api/test/`; ponta a ponta em `e2e/`.
- Dados fictícios (Acme, Atlas, Vega, Lyra, Hydra). Nada de hex solto; alvos ≥ 44px; status nunca só por cor.
- Commits em português, Conventional Commits, sem `Co-Authored-By` e sem menção a Claude.

## Foco da revisão

Entradas que a spec não cita e que mais podem morder; cada uma tem o teste na tarefa dona do código:

1. JWT válido de um repositório cadastrado só em **outro** projeto, ou de outra equipe: 401 e nada gravado (T4).
2. `X-Project-Id` ausente, malformado, inexistente, arquivado ou de outra equipe: a mesma resposta 401 (T4).
3. Repositório apagado e recriado com o mesmo nome depois do primeiro aviso: 401; renomeado: continua valendo (T4).
4. JWT expirado, de outra audiência, `alg: none` ou HS256, emissor desconhecido, ou gigante: 401, sem consultar o banco; chaves do GitHub fora do ar: 500 e nada gravado (T3 e T4).
5. Repositório removido enquanto o aviso é gravado: 401 e nenhuma observação (T4).
6. Na action: workflow sem `id-token: write` falha com a explicação, mesmo com `fail-on-error: 'false'`; o JWT nunca aparece no log (B1).

## Critérios de aceite

- [ ] Admin cadastra `dono/nome` no painel, vê o identificador do projeto e remove o repositório; membro só vê. Cadastro repetido (sem diferenciar maiúsculas), formato inválido e o 11º repositório são recusados em português.
- [ ] `POST /ingest/deploys` com o JWT de um repositório cadastrado no projeto do cabeçalho grava a observação (202, mesma resposta de hoje) e marca o repositório como confirmado e usado.
- [ ] Todo caso do "Foco da revisão" responde como descrito; a resposta não diz qual conferência falhou.
- [ ] O token `envp_…` continua funcionando exatamente como antes (a suíte atual passa sem mudança de comportamento).
- [ ] O painel mostra o trecho "GitHub Actions (sem segredo)" com o `project:` já preenchido e `permissions: id-token: write`; sem `PUBLIC_API_URL` a seção diz que está indisponível e o trecho não aparece.
- [ ] A action v2.1.0 funciona nos dois modos; nenhum segredo, JWT ou token no log; a varredura de neutralidade segue verde.
- [ ] Tabela nova com RLS; dados de uma equipe nunca aparecem para outra.
- [ ] A tela cobre vazio, carregando, erro, indisponível, sem permissão e remoção; funciona só com teclado e a 375px.
- [ ] Os cinco portões verdes nos dois repositórios.

## Fora de escopo

- GitHub Enterprise Server; GitLab, Azure e Bitbucket (cada um tem o seu OIDC, mas seguem com o token).
- Restringir por branch, `environment` ou workflow; comparar `ref`/`sha` com o corpo (pendência).
- Limite e retenção por repositório autorizado: seguem com a [chore 14](../chore/14-limite-por-token-de-ingestao.md).
- Prova de ponta a ponta com um deploy real do próprio .env: depende de um projeto na produção (usuário), ver "Depois do merge".

## Plano

**Ordem de entrega:** primeiro a **parte B** (`dotenv-actions`), com a v2.1.0 publicada; depois a **parte A** (este repositório). A action nova contra uma API antiga só recebe 401 e ninguém a usa antes de o painel mostrar o trecho; já o trecho não pode citar uma entrada que a action ainda não tem. Cada parte tem o seu PR (`feat(fase 4): …`; o da action segue o padrão dela, `feat: …`). Os dois repositórios estão na allowlist do git-guard (conferida em 2026-12-21), então commit, push e PR seguem o fluxo normal nos dois; se o guard bloquear algo, parar e avisar. A publicação das tags da action é a exceção, por outro motivo (ver B4).

### Parte A — `dotenv` (API, web, docs)

#### Tarefa A0 — Design e documentos [docs]

- ADR 0014: aprovado em 2026-12-21 (estado "aceita").
- `docs/superpowers/specs/2026-12-01-env-fase2-design.md`: §5.3 ganha um parágrafo "Identidade do pipeline (OIDC)"; a linha "Aviso do pipeline forjado" do §11 passa a citar o JWT de um repositório autorizado pelo admin.
- `docs/design/screens/`: adaptar `App-Config-Aviso.html` (seção "Repositórios autorizados" abaixo do token, com a linha "Identificador do projeto" e o botão Copiar) e criar `App-Config-Aviso-Repositorios-Vazio.html`, `-Repositorios-Erro.html` (nome inválido ou repetido), `-Repositorios-Remover.html` (`ConfirmModal`) e `-Repositorios-Indisponivel.html`; ajustar `App-Config-Aviso-Somente-Leitura.html`. Desktop e 375px, só tokens existentes, "Plataforma A" no lugar de marca. Descrever na seção "Aviso do pipeline" de `docs/design/docs/SCREENS.md`.
- Commit: `docs: design e decisão do aviso do pipeline por OIDC`.

#### Tarefa A1 — Contrato em `packages/shared`

**Arquivos:** `packages/shared/src/pipeline-notice.ts`; teste em `packages/shared/src/__tests__/pipeline-notice.test.ts`.

**Produz:** `INGEST_REPOSITORIES_MAX = 10`; `INGEST_REPOSITORY_NAME_MAX = 200`; `PROJECT_ID_HEADER = 'x-project-id'`; `addIngestRepositorySchema` (`{ provider: string 1..40, name: texto aparado, 1..200 }`, `AddIngestRepository`); `ingestRepositorySchema` (`{ id, provider, providerLabel, name, createdAt, lastUsedAt | null, confirmed: boolean }`, `IngestRepository`); `pipelineIdentitySchema` (`{ available: boolean, projectId: string, providers: { id, label }[], repositories: IngestRepository[] }`); `pipelineNoticeViewSchema` ganha `identity: pipelineIdentitySchema`.

- [ ] Testes (falhando antes): `addIngestRepositorySchema` apara `' Acme/Atlas-API '` para `'Acme/Atlas-API'`; recusa vazio, 201 caracteres e caractere de controle com mensagem em português; `pipelineNoticeViewSchema` recusa uma resposta sem `identity`; `pipelineIdentitySchema` aceita `available: false` com listas vazias.
- [ ] Implementar reaproveitando `requiredText`; exportar em `index.ts`.
- [ ] `pnpm --filter @env/shared test` (inclui a neutralidade) passa. Commit `feat(shared): contrato dos repositórios autorizados a avisar`.

#### Tarefa A2 — Banco

**Arquivos:** `apps/api/prisma/schema.prisma`; migração `apps/api/prisma/migrations/20261222120000_aviso_por_oidc/migration.sql`; `apps/api/test/rls.int-spec.ts`.

**Modelo `IngestRepository`** (`@@map("ingest_repositories")`): `id uuid`, `teamId`, `projectId`, `provider` (id da plataforma), `name` (como o admin digitou, para exibir), `nameKey` (`name` em minúsculas, para comparar), `externalId String?` (`repository_id`, gravado no primeiro uso), `ownerId String?` (`repository_owner_id`), `createdAt`, `lastUsedAt?`; relações com `Team` e `Project`; `@@unique([projectId, provider, nameKey])`; `@@index([projectId, provider, externalId])`. A migração termina com `ALTER TABLE "ingest_repositories" ENABLE ROW LEVEL SECURITY;`.

- [ ] Teste (falhando antes): o teste de RLS cobre `ingest_repositories` (conferir como `rls.int-spec.ts` lista as tabelas); inserir o mesmo `nameKey` duas vezes no mesmo projeto e plataforma viola a unicidade, e em outro projeto não.
- [ ] Escrever a migração; `pnpm run codegen`; conferir o `reset-db` de testes (limpa a tabela nova). Commit `feat(api): tabela dos repositórios autorizados a avisar`.

#### Tarefa A3 — Porta e verificador do GitHub

**Arquivos:** `apps/api/src/adapters/types.ts`; `apps/api/src/adapters/github/github-oidc-verifier.ts` (novo); `apps/api/src/adapters/registry.ts`; `apps/api/src/adapters/adapters.module.ts`; teste `apps/api/src/adapters/github/__tests__/github-oidc-verifier.spec.ts`.

**Produz:**
```ts
export interface PipelineIdentity { provider: string; repositoryId: string; ownerId: string; repository: string }
export interface PipelineIdentityVerifier {
  readonly issuer: string;
  /** `null` = o JWT não serve (assinatura, emissor, audiência, prazo, algoritmo ou claims ruins). Erro de rede propaga. */
  verify(jwt: string, audience: string): Promise<PipelineIdentity | null>;
  /** Valida e normaliza o texto digitado pelo admin; `null` se não for um repositório válido. */
  parseRepository(input: string): { name: string; key: string } | null;
}
```
`ProviderEntry` ganha `identity?: PipelineIdentityVerifier`; `ProviderRegistry.identityVerifiers(): { id: string; label: string; verifier: PipelineIdentityVerifier }[]`; `createProviders(safeFetch?, identityKeys?: JWTVerifyGetKey)`. `GitHubOidcVerifier(keys = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks')))` com emissor `https://token.actions.githubusercontent.com`.

- [ ] Testes (falhando antes), com par de chaves RS256 gerado no teste e `createLocalJWKSet`: JWT válido devolve `{ provider: 'github', repositoryId: '1296269', ownerId: '583231', repository: 'acme/atlas-api' }`; devolve `null` para emissor errado, audiência errada, expirado, assinado por outra chave, `alg: none`, HS256, sem `repository_id`, `repository_id` não numérico; chaves que falham ao buscar (`getKey` lançando) **propaga** o erro; `parseRepository('Acme/Atlas-API')` → `{ name: 'Acme/Atlas-API', key: 'acme/atlas-api' }`; `null` para `a`, `a/b/c`, `../x`, `a/..`, `a b/c`.
- [ ] Implementar com `jwtVerify` (`algorithms: ['RS256']`, `requiredClaims: ['exp', 'sub']`, `clockTolerance: 30`), tratando os erros de token ruim como no `TokenVerifier` (mesma lista). Registrar no `github` do registro; `AdaptersModule` não muda de forma (a fábrica usa a chave remota).
- [ ] Commit `feat(api): verificador da identidade do pipeline do GitHub`.

#### Tarefa A4 — Autenticação da ingestão

**Arquivos:** `apps/api/src/pipeline-notice/ingest-token.ts`, `ingest-auth.service.ts` (novo), `ingest.service.ts`, `ingest.controller.ts`, `pipeline-notice.module.ts`; testes em `__tests__/ingest-token.spec.ts`, `__tests__/ingest-auth.service.spec.ts` (novo), `__tests__/ingest.service.spec.ts` (ajustar) e `apps/api/test/pipeline-identity.int-spec.ts` (novo).

**Produz:**
```ts
// ingest-token.ts
export type IngestCredential = { kind: 'token'; value: string } | { kind: 'jwt'; value: string };
export function readCredential(header: string | undefined): IngestCredential | null; // `envp_…` válido, ou 3 partes base64url com no máx. 4096 caracteres
// ingest-auth.service.ts
export interface IngestCaller { teamId: string; projectId: string; touch(tx: Prisma.TransactionClient, now: Date): Promise<boolean> }
class IngestAuthService { authenticate(authorization: string | undefined, projectId: string | undefined): Promise<IngestCaller> } // lança o mesmo `unauthorized()`
// ingest.service.ts
receive(authorization: string | undefined, projectId: string | undefined, body: unknown): Promise<DeployNoticeResult>
```
O controller lê `@Headers(PROJECT_ID_HEADER)`. `touch` do token é o `updateMany({ id, tokenHash })` de hoje; o do repositório, primeiro `updateMany({ id, externalId: null }, { externalId, ownerId })`, depois `updateMany({ id, externalId: repositoryId }, { lastUsedAt })`, e `count === 0` no segundo é `false`. A busca do repositório é por `{ projectId, provider, OR: [{ externalId: repositoryId }, { externalId: null, nameKey }] }`. A leitura da credencial acontece **antes** de olhar o corpo, como hoje; a escolha do verificador usa o `iss` do JWT sem verificar (`decodeJwt`), só para despachar.

- [ ] Testes unitários (falhando antes): `readCredential` separa `envp_…`, JWT, `Bearer` mal formado, 4097 caracteres e valor vazio; `IngestAuthService` com banco e verificador falsos: token continua indo pelo hash; JWT com emissor desconhecido → `UNAUTHENTICATED` sem consultar o banco; verificador que lança erro de rede propaga (500); cabeçalho `X-Project-Id` que não é UUID → `UNAUTHENTICATED` sem consultar o banco; o teste da corrida em `ingest.service.spec.ts` usa a assinatura nova e continua passando.
- [ ] Testes de integração (`pipeline-identity.int-spec.ts`; `PUBLIC_API_URL` definida só neste arquivo; `ProviderRegistry` trocado por um com chaves de teste, como os outros testes trocam o `SAFE_FETCH`). Cada linha é um `it`:
  - repositório cadastrado, primeiro aviso: 202, observação gravada na equipe e projeto certos, `externalId`/`ownerId` gravados e `lastUsedAt` preenchido; o segundo aviso com os mesmos ids também vale;
  - mesmo JWT sem `X-Project-Id`, com UUID inexistente, de projeto arquivado e de projeto de outra equipe: 401 `UNAUTHORIZED` idêntico, nada gravado;
  - repositório cadastrado só no projeto B, aviso citando o projeto A (mesma equipe e de outra equipe): 401;
  - duas equipes com o mesmo repositório cadastrado: cada aviso cai só no projeto citado;
  - id diferente do gravado (repositório recriado): 401; nome diferente com o mesmo id (renomeado): 202;
  - JWT expirado, audiência de outro serviço, `alg: none`, HS256, outra chave e emissor desconhecido: 401; `Authorization` de 5000 caracteres: 401;
  - chaves fora do ar: 500 e nada gravado;
  - repositório removido entre a conferência e a gravação: 401 e nenhuma observação;
  - corpo inválido de quem não se autenticou: 401, não conselho de validação;
  - o token `envp_…` continua valendo, com e sem `X-Project-Id` (o cabeçalho é ignorado no modo token); a suíte `pipeline-notice.int-spec.ts` passa inteira, sem edição.
- [ ] Implementar. Commit `feat(api): aviso do pipeline autenticado por identidade do repositório`.

#### Tarefa A5 — Administração dos repositórios e a tela do painel (API)

**Arquivos:** `apps/api/src/pipeline-notice/ingest-repositories.service.ts` (novo), `pipeline-notice.controller.ts`, `pipeline-notice.service.ts` (`get` devolve `identity`), `pipeline-notice.module.ts`; testes em `apps/api/test/pipeline-identity.int-spec.ts` (mesmo arquivo, bloco "painel").

**Rotas** (`:project` é o slug): `POST /projects/:project/pipeline-notice/repositories` (`@AdminOnly()`, corpo `AddIngestRepository`, responde 201 com `IngestRepository`) e `DELETE /projects/:project/pipeline-notice/repositories/:id` (`@AdminOnly()`, 204). Ambas com `lockProject` + `assertStillAdmin`, como o `generate`. `identity.available` é `PUBLIC_API_URL` definida **e** ao menos um verificador; `providers` vem de `registry.identityVerifiers()`. Cadastro com plataforma desconhecida, nome que `parseRepository` recusa (campo `name`), repetido (`CONFLICT`) ou além do limite (`CONFLICT`) recebe mensagem em português.

- [ ] Testes de integração (falhando antes): admin cadastra e a resposta traz `confirmed: false`; `GET` mostra `identity` com `projectId`, os repositórios e `providers`; sem `PUBLIC_API_URL`, `available: false`; membro não cadastra nem remove (403); admin de outra equipe: 404; repetido com outra caixa: 409; 11º: 409; plataforma desconhecida e nome inválido: 400 com `fields.name`; remover um id de outro projeto ou equipe: 404 e nada some; a remoção vale na hora (o aviso seguinte recebe 401); o `GET` nunca traz `externalId` nem `ownerId`.
- [ ] Implementar. Commit `feat(api): cadastrar e remover repositórios autorizados a avisar`.

#### Tarefa A6 — Trecho "GitHub Actions (sem segredo)"

**Arquivos:** `apps/api/src/adapters/pipeline-snippets.ts`; teste `apps/api/src/adapters/__tests__/pipeline-snippets.spec.ts`; chamada em `pipeline-notice.service.ts`.

**Assinatura:** `buildPipelineSnippets(endpoint: string, base: string, oidc?: { projectId: string }): PipelineSnippet[]`. Com `oidc`, entra depois do trecho do GitHub o `github_actions_oidc` ("GitHub Actions (sem segredo)"): `permissions: { id-token: write, contents: read }` com comentário dizendo que `permissions` do job substitui os padrões e que `contents: read` é o que o checkout precisa; a action `@v2` com `url`, `project`, `environment`, `service`; **sem** `token`.

- [ ] Testes (falhando antes): sem `oidc`, a lista é a de hoje (4 trechos, igual byte a byte); com `oidc`, 5 trechos, o novo contém `id-token: write`, `project: '<uuid>'`, a base entre aspas YAML, `@v2` e nenhum `token:`, `secrets.` nem `curl`.
- [ ] Implementar; o serviço passa `oidc` só quando `identity.available`. Commit `feat(api): trecho do GitHub Actions sem segredo`.

#### Tarefa A7 — Painel (web)

**Arquivos:** `apps/web/src/features/pipeline-notice/RepositoriesSection.tsx` (novo), `usePipelineNotice.ts` (`useAddRepository`, `useRemoveRepository`), `PipelineNoticePanel.tsx` (monta a seção), `RemoveRepositoryModal.tsx` (novo, sobre o `ConfirmModal` como o `RegenerateModal`); testes em `__tests__/RepositoriesSection.test.tsx` e no do painel.

**Comportamento:** seção "Repositórios autorizados" com a explicação ("Avisos sem token: o pipeline prova de qual repositório vem. Vale o repositório inteiro, de qualquer branch."), a linha "Identificador do projeto" (mono, com `CopyButton`), a lista (nome em mono, `Tag` "Confirmado" ou "Aguardando o primeiro aviso", "usado há …", botão Remover para admin) e o formulário (React Hook Form + `zodResolver(addIngestRepositorySchema)`, campo "Repositório" com dica `dono/nome`; o select de plataforma só aparece com mais de uma; erros do servidor no campo via `applyApiErrors`). Indisponível: texto que diz que o administrador do servidor precisa definir o endereço público da API; sem lista nem formulário. Membro: lista e identificador, sem formulário nem Remover. Estados: carregando e erro herdados do painel; vazio com texto; enviando com botão desativado e clique duplo único.

- [ ] Testes de comportamento (falhando antes, msw): lista vazia; admin cadastra e o item aparece; erro 409 do servidor aparece no campo; Remover pede confirmação e só então chama a API; cancelar volta o foco ao botão; membro não vê formulário nem Remover; `available: false` mostra só o aviso; o identificador é copiado; nenhum texto de marca.
- [ ] Implementar com os primitivos de `components/ui/`, só tokens. Commit `feat(web): repositórios autorizados no painel do aviso do pipeline`.

#### Tarefa A8 — Ponta a ponta e fechamento

- [ ] `e2e/pipeline-notice.spec.ts`: admin cadastra e remove um repositório; o trecho sem segredo aparece com o identificador do projeto; membro vê sem poder editar; desktop e 375px; `expectAccessibleScreen`, `expectNoHorizontalScroll`, `expectTargetSizes`. O aviso por JWT em si fica nos testes de integração (o e2e não tem as chaves do GitHub).
- [ ] Docs: `docs/operacao/operacao.md` ganha a linha "a API precisa alcançar `token.actions.githubusercontent.com` (saída https) para validar avisos por identidade"; `.env.example` da API comenta que a audiência do OIDC é a `PUBLIC_API_URL`; `pendencias.md` ganha "aviso verificado" (marcar na tela quando `ref` e `sha` do JWT coincidem com o corpo) e a linha de rate limit por IP ganha "runners do GitHub compartilham faixas de IP"; a [chore 14](../chore/14-limite-por-token-de-ingestao.md) ganha "o mesmo limite e a mesma retenção valem por repositório autorizado".
- [ ] `pnpm gates --all` (migração e `shared` mudam). Painel no navegador com Playwright, desktop e 375px, só teclado, tentando quebrar (nome longo, lista cheia, clique duplo, recarregar no meio, link direto); capturas em `test-results/homologacao/`.
- [ ] Revisor com a história e o diff; sugestões com destino; PR `feat(fase 4): aviso do pipeline por identidade do GitHub Actions (OIDC)` com o comentário de pareceres; CI verde; squash com assunto e corpo; marcar esta história como concluída e atualizar os índices (README do backlog, `fase-2/README.md`).

### Parte B — `dotenv-actions` (a action)

#### Tarefa B1 — OIDC no `notify.sh`

**Arquivos:** `notify-deploy/notify.sh`, `test/fake-server.mjs`, `test/notify-deploy.test.sh`.

O fake-server ganha uma rota `GET /_oidc?audience=…` que exige `Authorization: bearer <ACTIONS_ID_TOKEN_REQUEST_TOKEN de teste>`, grava a chamada (com a audiência) e devolve `{"value":"<JWT de teste>"}` (três partes, sem assinatura real); `POST /ingest/deploys` passa a gravar também o cabeçalho `x-project-id`.

**Comportamento novo:** com `ENV_TOKEN` vazio, o script exige `ENV_PROJECT` (UUID), exige `ACTIONS_ID_TOKEN_REQUEST_URL` e `ACTIONS_ID_TOKEN_REQUEST_TOKEN`, pede o JWT com `audience` igual à base já validada (codificada com `jq @uri`; o token de pedido passa por `curl -K -`, nunca por argumento), confere que a resposta tem três partes base64url, imprime `::add-mask::` com o JWT e segue o fluxo de hoje com `Authorization: Bearer <jwt>` e `X-Project-Id`. A regra "https, ou localhost em http" vira a função `exige_https_ou_local` e vale também para `ACTIONS_ID_TOKEN_REQUEST_URL`. Falta de variável do runner e `project` inválido são **erro de configuração** (sempre falham); falha ao pedir o JWT obedece a `fail-on-error`. Com `ENV_TOKEN` preenchido, nada muda e `ENV_PROJECT` é ignorado.

- [ ] Testes (falhando antes): sem token e sem `ACTIONS_ID_TOKEN_REQUEST_URL` → falha com mensagem que cita `permissions: id-token: write`, mesmo com `ENV_FAIL_ON_ERROR=false`; sem token e `ENV_PROJECT` vazio ou fora do formato → falha; caminho feliz: o servidor falso recebe o pedido do JWT com a audiência igual à base (sem barra final), depois o aviso com `Authorization: Bearer <jwt>` e `x-project-id`; o JWT e o token de pedido não aparecem no stdout nem no stderr, exceto na linha `::add-mask::`; endpoint de JWT que responde 500 com `fail-on-error=false` → passo verde com `::warning::`, com `true` → falha; endpoint com `value` que não é JWT → falha; modo token inalterado (os testes atuais passam sem edição); `ENV_PROJECT` com aspas ou `$(…)` é recusado e nunca executado.
- [ ] Implementar. `shellcheck` limpo. Commit `feat: autenticar pela identidade do job (OIDC) quando não há token`.

#### Tarefa B2 — `action.yml` e README

**Arquivos:** `notify-deploy/action.yml`, `notify-deploy/README.md`, `README.md`.

- [ ] `token` passa a `required: false`; nova entrada `project` (`required: false`, "Identificador do projeto, mostrado no painel. Obrigatório sem `token`"), repassada por `env: ENV_PROJECT`; o passo "Mascarar o token" só roda se houver token (`if: inputs.token != ''`).
- [ ] README: seção "Sem segredo (OIDC)" com o exemplo do trecho, `permissions: id-token: write`, a nota de que `permissions` do job substitui os padrões, o limite (PRs de fork não recebem o JWT) e a tabela de entradas atualizada; segurança: a confiança é no repositório inteiro.
- [ ] Commit `docs: entrada project e uso sem segredo`.

#### Tarefa B3 — Repetir o 409 (vinda das pendências)

A pendência de 2026-12-15 (a action não tenta de novo no 409, e o guia de operação já promete que sim) toca o mesmo `notify.sh` e o trecho do pipeline, então entra aqui.

- [ ] Teste (falhando antes): o servidor falso responde 409 duas vezes e depois 202: o script termina verde com três chamadas; 409 nas três tentativas falha (ou avisa, com `fail-on-error=false`); 401 não repete.
- [ ] Implementar um laço curto de até 3 tentativas, só para 409, com 2 s de espera; o `curl --retry` continua cuidando de timeout, 429 e 5xx. README da action e `docs/operacao/operacao.md` dizem o mesmo. A linha da pendência já saiu de `pendencias.md` (movida para esta história em 2026-12-21). Commit `fix: repetir o aviso quando a API responde 409`.

#### Tarefa B4 — CI e entrega

- [ ] `.github/workflows/ci.yml`: novo job `oidc` com `permissions: { contents: read, id-token: write }`, que roda `uses: ./notify-deploy` **sem token**, com `project` de teste, contra o servidor falso, e confere que o `Authorization` recebido é um JWT cuja audiência é a base e cujo claim `repository` é `$GITHUB_REPOSITORY`. Prova de verdade que as variáveis do runner chegam a uma action composite. Fica fora de PR vindo de fork (`if: github.event.pull_request.head.repo.full_name == github.repository || github.event_name != 'pull_request'`).
- [ ] `shellcheck`, testes e o job `oidc` verdes; PR `feat: autenticar pelo OIDC do GitHub, sem token (v2.1.0)`; merge com squash.
- [ ] **Publicação (confirmar com o usuário antes):** tag `v2.1.0` e mover a tag `v2` para ela. Mover `v2` muda, na hora, o que roda em todo workflow que usa `@v2` e é difícil de desfazer, por isso pede o aval dele a cada vez (não é o git-guard). Só então a Parte A pode mostrar o trecho.

## Depois do merge (usuário)

- Cadastrar o repositório do próprio `dotenv` num projeto da produção e avisar o .env a cada deploy com a action no modo sem segredo: é a prova ponta a ponta (a pendência "Avisar o próprio .env a cada deploy" passa a usar o OIDC).

## Riscos e limites conhecidos

- Até o primeiro aviso a confiança é pelo nome do repositório (ver decisões).
- O repositório inteiro é confiável: qualquer workflow dele, de qualquer branch, avisa o projeto.
- A API passa a depender de alcançar o GitHub para validar avisos por identidade (cache em memória por instância; o token não depende disso).
- O nome exibido de um repositório renomeado fica o antigo (o número é o que vale).
- PRs de fork não recebem `id-token`: lá a action falha com a explicação.
