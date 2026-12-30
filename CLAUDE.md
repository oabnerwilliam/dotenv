# .env — Gerenciador de ambientes de homologação

A sessão principal do Claude recebe o pedido, planeja, implementa e decide quando uma história está pronta, com a revisão do subagente `revisor` no fim.

- Spec: `docs/superpowers/specs/2026-11-25-env-fase1-design.md`
- Roteiro: `docs/superpowers/plans/2026-11-25-env-fase1.md`
- Convenções e contratos: `docs/superpowers/plans/2026-11-26-env-fase1-convencoes.md`
- Histórias, cada uma com seu plano de implementação: `docs/backlog/fase-N/NN-slug.md` (a fase 1 está em `docs/backlog/fase-1/`). História decidida mas ainda sem plano é um **esqueleto de planejamento** (estado "a planejar"; formato em `docs/backlog/README.md`): ao registrar uma ideia aprovada pelo usuário que ainda não vai ser implementada, criar o esqueleto, não um plano completo
- Design: `docs/design/`

## Fluxo de desenvolvimento

A **sessão principal** planeja e implementa. Há um único subagente, o `revisor` (`.claude/agents/revisor.md`), somente leitura e com contexto limpo, chamado no fim. Os agentes antigos (planejador, designer, dev-back, dev-front, homologador) estão em `.claude/agents-arquivados/`, para consulta.

1. **Planejar primeiro.** O usuário escolhe a história. Antes de qualquer código, rever o plano que já existe nela contra o código atual (roteiro em `.claude/agents-arquivados/planejador.md`): ler spec, convenções e `docs/backlog/pendencias.md`; mover para a história o que toca nos arquivos dela; apontar contradições com a spec; listar decisões em aberto. Levantar os casos de borda, cada um com o comportamento esperado e o teste: instalação própria (quem hospeda o app por conta), usuário sem permissão, falha ao carregar e nomes de marca fora de `apps/api/src/adapters/`. Registrar decisão arquitetural real em `docs/adr/NNNN-slug.md`. Apresentar o plano e **esperar a aprovação** (em sessão autônoma, vale a seção abaixo).
2. **Design.** Se a história tiver tela nova ou alterada, ler `docs/design/` e adaptar ou criar o HTML da tela em `docs/design/screens/` (estados vazio, carregando, erro, desativado e foco; desktop e 375px; só tokens existentes). Mudança visual grande volta para o usuário aprovar.
3. **Branch.** Atualizar a `main` e criar `feat/fN-NN-slug` (ou `fix/`, `chore/`, `docs/`), com a fase no nome: `feat/f2-20-dev-pelo-ticket` na fase 2, `f3` na fase 3; nas histórias da iniciativa de navegação (`docs/backlog/navegacao/`), `nav`: `feat/nav-01-casca-fixa`; na de onboarding (`docs/backlog/onboarding/`), `onb`: `feat/onb-01-textos-e-dicas`; na de arquitetura (`docs/backlog/arquitetura/`), `arq`: `chore/arq-01-padrao-e-board`. Ver "Git e GitHub".
4. **Implementar na sessão principal.** Antes de começar, conferir a memória livre e se o Docker está no ar. Uma tarefa por vez, com TDD, commits pequenos e, a cada passo, só o arquivo de teste da tarefa. Primeiro o contrato em `packages/shared`, depois API e interface. Ver "Como implementar".
5. **Conferir.** Rodar `pnpm gates` com os specs e2e da área (ver "Portões"). Com UI, usar o app no navegador (Playwright), em desktop e 375px, só com teclado, tentando quebrar: texto longo, lista vazia, clique duplo, recarregar no meio, link direto; screenshots em `test-results/homologacao/`.
6. **Revisar.** Chamar o `revisor` com a história e o diff. Corrigir o que for relevante e resumir ao usuário o que foi aceito e o que foi ignorado, com o motivo. Bloqueante ou importante: corrigir numa leva só e chamar o revisor de novo. Cada sugestão recebe um destino (ver "Destino das sugestões").
7. **Entregar.** Com tudo aprovado e as sugestões destinadas: push, PR com um comentário de pareceres, marcar a história como concluída e merge com squash.

Regras gerais:
- `Explore` só para varrer muito código; nunca para implementar.
- **Não delegar implementação** a subagentes, a menos que o usuário peça.
- Ao final, explicar ao usuário o que o código faz e por quê (aprendizado faz parte do objetivo).

### Como implementar

Estes critérios eram dos agentes de desenvolvimento e continuam valendo.

**Sempre**
- TDD: teste falhando, implementação mínima, teste passando.
- Antes de usar uma API de biblioteca ou framework, conferir a documentação da versão instalada.
- Nada além do que a história pede (YAGNI).
- Sem segredos no código; atualizar `.env.example` quando surgir variável.

**Back-end (API, banco, `packages/shared`)**
- Contratos e regras puras em `packages/shared`.
- Validar toda entrada no servidor; autorizar pelo papel; filtrar toda consulta pela equipe e testar o isolamento.
- Toda tabela nova com RLS ligado na migração.
- Concorrência garantida no banco, não só no código.
- Seguir a seção "Segurança" das convenções.
- Não alterar a interface além do combinado no plano.

**Front-end**
- Padrão de arquitetura ([ADR 0019](docs/adr/0019-padrao-de-arquitetura-do-web.md)), para código novo e para o já migrado: `const` com arrow function; um componente por arquivo; em `features/`, a tela principal em `ui/` e os outros componentes em `components/`; funções, constantes e tipos em `utils/{functions,constants,types}.ts`; hooks em `hooks/`, um por arquivo. Componente com estado, ref, efeito, consulta, mutação ou formulário tem um hook `use<Componente>` que devolve dados e funções, nunca JSX. No hook, funções em `useCallback` e listas, objetos e cálculos em `useMemo`.
- Testes de comportamento (o que a pessoa vê e faz).
- Converter os estilos das telas em classes Tailwind com os tokens; nenhum hex solto.
- Reaproveitar os primitivos de `src/components/ui/`; domínio em `src/components/env/`.
- Tipos e validação vêm de `packages/shared`.
- Elementos semânticos reais, teclado completo, foco visível; cobrir carregando, vazio e erro.
- Contraste ≥ 4.5:1 e status nunca só por cor.
- Dados sempre fictícios (repositório público).
- Não alterar a API além do combinado no plano.

## Destino das sugestões

Nenhum merge com sugestão ou limite conhecido **sem destino**. Vale para o revisor, para a conferência no navegador e para o que a própria implementação apontar.

| Destino | Quando | Onde |
|---|---|---|
| Corrigir no PR | Pequena, sem mudar o escopo, e está no código que o PR mudou ou que a próxima história reutiliza | No próprio PR; o revisor confere |
| Registrar | Vale fazer, mas é grande, mexe em outra área ou pede decisão do usuário | Na história que vai tocar o código; sem uma, em `docs/backlog/pendencias.md` |
| Descartar | Caso raro, cosmético ou sem uso hoje | No comentário do PR, com o motivo |

- O comentário de pareceres do PR mostra o destino de cada sugestão. O registro entra na mesma branch.
- Divergência com a spec nunca é descartada: o usuário decide.
- Em sessão autônoma, a sessão principal decide os destinos; o que mudar o comportamento do produto para e pergunta.
- No planejamento, ler `pendencias.md` e mover para a história o que toca nos arquivos dela.
- A cada três ou quatro histórias concluídas, revisar `pendencias.md` com o usuário: corrigir, descartar ou virar história.

## Sessões autônomas (em segundo plano)

O plano escrito em cada história, aprovado pelo usuário, autoriza implementá-la sem nova confirmação quando o usuário pedir uma sessão autônoma.

- Pode seguir para a próxima história pedida somente depois do merge da anterior, respeitando as dependências do roteiro.
- Ajustes técnicos pequenos (versão, nome, arquivo) são decididos na hora e registrados no PR.
- Tela nova que usa só componentes e tokens existentes segue sem aprovação; anexar screenshots no PR para o usuário revisar depois.
- Ao terminar cada história: marcar `**Estado:** concluída` e os passos feitos.

**Parar e perguntar** (deixando o trabalho na branch e explicando o ponto):
- falta credencial, segredo, conta externa ou programa que só o usuário pode providenciar;
- critério de aceite ou spec contradiz a realidade e a saída muda o comportamento do produto;
- seria preciso mudar a identidade visual, a stack ou afrouxar uma regra de segurança;
- ação destrutiva ou irreversível fora do fluxo normal de PR;
- o git-guard bloqueou algo;
- portões continuam vermelhos após três tentativas de correção;
- fase 3, histórias 04 a 06 (VPS, domínio, segredos e Google de produção; a antiga história 12 da fase 1).

Nunca fazer merge com portão vermelho, teste pulado ou parecer REPROVADO.

## Portões

**O local roda só o necessário; o CI roda tudo e é o portão final. Nunca fazer merge com o CI vermelho.** Vale sempre, com ou sem memória sobrando, e acima do que uma skill ou um subagente mandar.

**Local, antes do push:** `pnpm gates [e2e/<spec>.spec.ts ...]` (`scripts/gates-changed.mjs`). Lê o diff contra `origin/main` e roda:
- `lint`, `typecheck` e `build`, completos;
- unidade: os testes da pasta de cada arquivo alterado e os testes alterados, sem seguir imports (no web, um arquivo de `features/<área>/` puxa todos os testes da área; fora de `features/`, um de `hooks/` ou `utils/` puxa também os da pasta de cima);
- integração da API: os da pasta, pela lista em `scripts/lib/plan-gates.mjs`;
- o teste de neutralidade, sempre;
- e2e: só os specs da área, passados na linha de comando, e os alterados;
- `packages/shared`: os testes dele; Prisma e Supabase: os de banco e RLS; configs e apoio de teste: nenhum teste extra;
- pasta sem teste próprio: o script avisa; se um teste de outra pasta cobre a mudança, rodar só esse arquivo.

**Suíte completa local** (`pnpm test`, `pnpm test:e2e`, `pnpm gates --all`, `vitest` ou `jest` sem arquivo): só quando o usuário pedir. Um hook (`.claude/hooks/suite-guard.mjs`) pede a confirmação dele.

**Depois de uma correção ou falha:** rodar de novo só o arquivo afetado. Timeout em teste de área não tocada fica para o CI, registrado no PR.

**CI, portão final:** depois do push, `gh pr checks --watch`; se falhar, `gh run view --log-failed`. O CI roda tudo, em ~10 min:

```
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```
Nunca fazer merge com o CI vermelho.

## Regras do projeto

- Monorepo pnpm: `apps/web` (React, Vite, Tailwind v4), `apps/api` (NestJS, Prisma), `packages/shared`.
- O front nunca acessa tabelas do Supabase; usa o Supabase só para login. RLS ligado sem políticas públicas.
- Toda consulta filtrada pela equipe do usuário.
- No front: dados do servidor no React Query, formulários no React Hook Form, estado global no Zustand, estado de URL no nuqs.
- Antes de mexer em UI: `docs/design/docs/DESIGN.md`, `COMPONENTS.md`, `SCREENS.md`, `tokens.css` e o HTML da tela em `docs/design/screens/`. **A spec vence o design quando divergirem.**
- Texto de interface em Inter; dados (ambientes, tickets, branches, serviços, PRs) em fonte mono.
- Nome de ambiente sempre por `<EnvName>`. Status sempre por `data-status`.
- Nada de hex solto. Alvos ≥ 44px. Ícones com `aria-hidden` ou `aria-label`.
- Minúsculas só por classe, nos pontos definidos no `DESIGN.md`; nunca `toLowerCase()` em dados exibidos.
- Interface em pt-BR.
- Testes unitários em `__tests__/` dentro da pasta do arquivo testado, nunca soltos ao lado do código. Integração da API em `apps/api/test/`; ponta a ponta em `e2e/`. Vale mesmo quando o plano de uma história citar outro caminho.
- Repositório **público**: nunca commitar segredos, `.env*` ou nomes e dados reais de empresa ou pessoas. Usar os fictícios (Acme, Atlas, Vega, Lyra, Hydra).

## Git e GitHub

- Remoto: `git@github-personal:oabnerwilliam/dotenv.git` (conta pessoal `oabnerwilliam`).
- `gh` sempre com `GH_TOKEN=$(gh auth token --user oabnerwilliam) gh ...`. Nunca usar `gh auth switch`.
- **Fase no nome** (desde a fase 2): branch `feat/f2-NN-slug` e título do PR `feat(fase 2): <o que a história entrega>` (`docs(fase 2): …`, `fix(fase 2): …`, `chore(fase 2): …`); na fase 3, `f3` e `fase 3`. **Iniciativa de navegação** (`docs/backlog/navegacao/`): branch `feat/nav-NN-slug` (também `fix/nav-…`, `chore/nav-…`, `docs/nav-…`) e título `feat(nav): <o que a história entrega>` (`docs(nav): …`, `fix(nav): …`, `chore(nav): …`). **Iniciativa de onboarding** (`docs/backlog/onboarding/`): o mesmo com `onb` (`feat/onb-NN-slug`, `feat(onb): …`). **Iniciativa de arquitetura** (`docs/backlog/arquitetura/`): branch `chore/arq-NN-slug` e título `chore(arq): …`. O título do PR vira o assunto do squash.
- Conventional Commits em português, **sem** linha `Co-Authored-By` e sem menção a Claude em commits e PRs. No squash, informar assunto e corpo explicitamente (`--subject` e `--body`).
- A `main` recebe mudanças só por PR, com squash (exceto o commit inicial de documentação).
- Git e gh de escrita: só a sessão principal, de dentro do repositório. Subagentes (o revisor) usam apenas `git status`, `diff` e `log`.
- Se o git-guard bloquear algo, parar e avisar o usuário. Nunca contornar.
