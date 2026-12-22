# ADR 0015 — Action com o endereço do .env embutido e `project` opcional no aviso por identidade

**Estado:** aceita (aprovada com o plano da [fase 4 · 03](../backlog/fase-4/03-action-com-endereco-embutido.md) em 2026-12-22) · **Data:** 2026-12-22 · **Altera:** [ADR 0014](0014-aviso-do-pipeline-por-oidc.md), decisão 3 · **Spec:** [fase 2](../superpowers/specs/2026-12-01-env-fase2-design.md), §5.3

## Contexto

Com o OIDC (ADR 0014), o workflow que avisa o .env precisa passar `url`, `project`, `environment` e `service`. A API já está publicada num domínio, então `url` não precisa mais ser repetida em cada workflow. E o `project` existe porque o JWT só diz o repositório: sem ele, o cadastro de um repositório alheio (feito por qualquer admin de qualquer equipe, sem provar que é dono) poderia capturar ou bloquear os avisos do dono verdadeiro. O objetivo do usuário é que, no caso ideal, o workflow leve só `environment` e `service`.

## Decisões

1. **O endereço oficial do .env fica embutido na action**, como último recurso: vale `url`; senão, `ENV_API_URL`; senão, o embutido. Quem usa outro .env, ou testa localmente, continua informando `url`. O embutido mora no `notify.sh` (se fosse o padrão da entrada `url`, a `ENV_API_URL` nunca seria lida). O repositório da action é público, então o domínio passa a aparecer nele: é uma exceção consciente à regra de não pôr o domínio no git, já que o domínio é o endereço público do site.
2. **`project` passa a ser opcional no modo sem segredo.** Com `X-Project-Id`, nada muda. Sem ele, a API considera **só repositórios já confirmados pelo número** (`externalId` e `ownerId` gravados), em projetos não arquivados, e o aviso vale se exatamente **um** projeto tem o repositório. Zero ou mais de um dá o mesmo 401 de sempre, sem dizer qual.
3. **O primeiro aviso de cada repositório precisa do `project`.** É ele que confirma o cadastro pelo número. Depois, o `project` pode sair do workflow.
4. **O painel mostra uma variação com o exemplo mínimo** (só `environment` e `service`), ao lado dos trechos de hoje, com um comentário dizendo quando ela vale. O trecho completo continua com `url` e `project`, porque serve a qualquer instalação e ao primeiro aviso.

## Por que só os confirmados

Um cadastro por nome vale até o primeiro aviso (ADR 0014). Se o caminho sem projeto aceitasse esse cadastro, quem cadastrasse `acme/atlas-api` antes da equipe verdadeira teria o cadastro "confirmado" pelo primeiro aviso dela e capturaria, para sempre, os avisos que ela mandasse sem `project`. O número só se grava depois de um JWT válido, e ninguém consegue um JWT de um repositório que não controla: cadastro de nome alheio nunca chega a "confirmado" e nunca conta aqui. Também não atrapalha um repositório já confirmado em outro projeto.

## Alternativas descartadas

- **Aceitar também o nome, se for único:** zero atrito no começo, mas abre a captura acima.
- **`project` sempre obrigatório:** o workflow não chega ao mínimo que o usuário quer.
- **Padrão da entrada `url` no `action.yml`:** a entrada nunca fica vazia, e a `ENV_API_URL` deixa de funcionar.
- **O painel omitir `url:` quando a instalação for a oficial:** a API teria de conhecer o endereço embutido na action, mais uma configuração para manter em sincronia.

## Riscos e limites

- **Quem tem outro .env e esquece o `url` manda a credencial ao endereço oficial.** Com token, sem `url` e sem `ENV_API_URL` (por exemplo, `ENV_API_URL: ${{ vars.X }}` com a variável indefinida), o token `envp_…` de um .env próprio vai ao `api.dotenv.tech`. Aceito pelo usuário em 2026-12-22: o caso principal é o .env oficial, e a action avisa no log (`::notice::`) e o README alerta. No modo sem segredo o dano é menor: o JWT tem a audiência do endereço oficial e não serve em outro lugar. Se isso incomodar, a saída é exigir `url` quando há token (o embutido valeria só sem segredo).
- O mesmo repositório confirmado em dois projetos (da mesma empresa, por exemplo) exige `project` sempre: sem ele, 401. A action sugere isso na mensagem.
- O domínio aparece no repositório público da action. Trocar de domínio exige uma nova versão da action; quem fixou por SHA ou não atualizou precisa passar `url` até lá.
- Uma versão antiga da API recusa o aviso sem `project` (401). A API precisa estar no ar antes de alguém tirar o `project` do workflow.
