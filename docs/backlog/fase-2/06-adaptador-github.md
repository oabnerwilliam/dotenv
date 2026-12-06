# 06 — Adaptador GitHub (conexão e listas)

**Estado:** em andamento · **Depende de:** 02, 03 · **Spec:** fase 2, §5.1 (porta de código), §5.2, §11 (token, SSRF, falha de plataforma) · **Tela:** alterada (Conexões: testar; Serviços: escolher o repositório)

Como admin, quero que o .env fale de verdade com o GitHub (só lendo), para testar se o token funciona e escolher o repositório de cada serviço numa lista, em vez de digitar o caminho.

## O que a história faz

Hoje a conexão com o GitHub é só um cadastro: o token fica cifrado, mas nada chama a plataforma. Esta história cria o primeiro **adaptador real** (`CodeProvider`): ele valida o token, lista os repositórios e lista os ambientes (*environments*) de um repositório. Também cria o `safeFetch`, o único caminho para chamadas externas.

## Decisões do usuário

1. (2026-12-06) **Escopo: só conexão e listas.** Ler deploys, pull requests, webhooks e o agendamento ficam para a história 07.
2. (2026-12-06) **Homologação com o GitHub real fica com o usuário, depois.** Os testes automáticos usam respostas falsas; o passo a passo para conferir ao vivo entra no PR.

## Decisões técnicas (sessão autônoma, registradas no PR)

- **`safeFetch`** (`apps/api/src/common/safe-fetch.ts`): só `https`; usa `node:https` com um `lookup` próprio que resolve o nome e **reconfere cada IP no momento de conectar** (a conexão usa o IP validado, então uma troca de DNS depois da conferência não vence a proteção); **não segue redirecionamentos** (3xx vira erro); tempo limite; corpo limitado a 2 MB; o token nunca entra em mensagem de erro. Fica fora de `adapters/` porque não cita marca.
- **GitHub:** `https://api.github.com`; com endereço base próprio (GitHub Enterprise Server), `<base>/api/v3`. Cabeçalhos `Accept: application/vnd.github+json` e `X-GitHub-Api-Version: 2022-11-28`.
- **Testar o token** (`GET /user`): 200 = `ok`; 401 = `invalid_credential`; 403 com limite esgotado (`x-ratelimit-remaining: 0` ou `retry-after`) = `rate_limited`; outro 403/404 = `no_access`; 5xx ou rede = erro ("Não foi possível falar com a plataforma", como já é hoje).
- **Listar repositórios** (`GET /user/repos`): até 5 páginas de 100 (500 repositórios), seguindo o cabeçalho `Link`; arquivados e desativados ficam de fora; a resposta diz se a lista está **completa**. O `externalId` é o `dono/nome` (`full_name`).
- **Listar ambientes** (`GET /repos/{dono}/{nome}/environments`): o caminho é validado por expressão regular e cada parte é codificada; 404 (recurso indisponível no plano) vira lista vazia. **Só o método do adaptador, com teste; a rota e a tela chegam com a história de importação** (YAGNI).
- **Teste de integração** com plataforma falsa (token escolhe a resposta) cobre a rota; o `safeFetch` foi conferido uma vez contra a API pública do GitHub (resposta `403` com `x-ratelimit-remaining: 0`, que é como o limite é sinalizado).
- **Rota nova:** `GET /projects/:project/repositories` (qualquer membro), sempre pela conexão de código do projeto. Sem conexão, ou conexão sem adaptador, responde `CONFLICT` em português. Cache em memória de 60 s por conexão, para o painel de serviços não bater no GitHub a cada abertura.
- **`ProviderInfo` ganha `canTest`** (a plataforma tem adaptador): a tela de Conexões ativa "Testar conexão" só onde existe teste.
- **Aviso "conferir" (pendência da 03):** o painel de Serviços marca "Fora da lista da conexão" (comparando sem maiúsculas) quando a lista veio **completa** e não tem o `externalId` salvo. Lista incompleta ou erro: nada é marcado.
- **Token de escopo mínimo:** a spec pede avisar quando o token tem escrita. O GitHub só informa os escopos dos tokens clássicos (`x-oauth-scopes`); fica registrado em `pendencias.md`, fora desta história.

## Critérios de aceite

- [x] Toda chamada externa passa pelo `safeFetch`: IP proibido, `http`, redirecionamento, corpo grande e tempo esgotado são recusados, sem expor o token.
- [x] "Testar conexão" funciona nas conexões GitHub e mostra o estado (conectada, token inválido, sem acesso, limite atingido); nas plataformas sem adaptador continua desativado.
- [x] O modal de serviço oferece a lista de repositórios da conexão do projeto; digitar continua possível; escolher preenche o caminho e o endereço.
- [x] O painel de Serviços marca "conferir" nos serviços cujo repositório não existe na conexão.
- [x] Sem conexão de código, ou com falha da plataforma, a tela segue funcionando (a integração nunca bloqueia a operação manual).
- [x] Nenhuma resposta, log ou erro traz o token; a varredura de neutralidade continua verde (marca só em `adapters/`).
- [x] Os cinco portões verdes.

## Fora de escopo

- Ler deploys, PRs, webhooks, agendamento, importação de ambientes e serviços (história 07 em diante).
- Aviso de token com permissão de escrita.

## Plano

1. **`safeFetch`** (TDD, com transporte injetável): `apps/api/src/common/safe-fetch.ts` + testes em `__tests__/`.
2. **Porta de código** em `adapters/types.ts`: `listRepositories` e `listEnvironments`; `ProviderConnection` recebe o `fetch` seguro; registro construído com o `safeFetch` injetado (`AdaptersModule`).
3. **Adaptador** em `adapters/github/`, com testes que simulam a API do GitHub.
4. **`shared`:** `canTest` em `providerInfoSchema`; `repositoryListSchema`.
5. **API:** `GET /projects/:project/repositories` com cache; teste de integração (isolamento entre equipes, sem conexão, falha da plataforma, sem vazamento).
6. **Web:** "Testar conexão" ativo; modal de serviço com lista; "conferir" nos serviços. Design primeiro (artboards).
7. **e2e:** o botão "Testar" aparece ativo na plataforma com adaptador (o clique não entra: um GitHub falso local não passa pela proteção contra SSRF, e a chamada real é coberta pelos testes da API e pela homologação manual).
8. **Docs:** `pendencias.md`, README da fase, passo a passo de homologação no PR.

## Parecer do revisor (2026-12-06)

Veredito inicial: MUDANÇAS (nenhum bloqueante).

| # | Achado | Destino |
|---|---|---|
| 1 | `safeFetch` só tentava o primeiro IP (IPv6 sem rota quebrava) | Corrigido: tenta todos os IPs conferidos, dentro do prazo total; testes |
| 2 | Aviso comparava com diferença de maiúsculas e dizia "não encontrado" para arquivado | Corrigido: compara sem maiúsculas e o texto é "Fora da lista da conexão"; teste |
| 3 | Transporte real sem teste | Corrigido: `createTransport` testado com servidor local (Host, corte de 2 MB, prazo total, recusa) |
| 4 | Prazo de 10 s não cobre o DNS (até 5 s) | Descartado: o `withTimeout` de 15 s do serviço cobre o pior caso |
| 5 | Sem deduplicação de chamadas simultâneas; erro não fica no cache | Registrado em `pendencias.md` |
| 6 | Foco após escolher no seletor não é testado | Registrado em `pendencias.md` |
