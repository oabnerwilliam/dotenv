# 08 — Adaptador Jira (tarefas)

**Estado:** concluída · **Depende de:** 02, 03, 06 · **Spec:** fase 2, §5.1 (porta de tarefas), §5.2, §8 (status com o nome exato), §11 (token, SSRF, falha de plataforma) · **Tela:** alterada (Conexões: dica do token; "Testar conexão" passa a funcionar no Jira)

Como admin, quero que o .env fale de verdade com o Jira (só lendo), para testar se o token funciona e, nas histórias seguintes, buscar tickets e listar os status em vez de digitá-los.

## O que a história faz

Cria o segundo **adaptador real**, o primeiro de tarefas (`TrackerProvider`): valida o token, busca tickets, lê um ticket e lista os status de um projeto com o **nome exato** do Jira. Só lê; nenhuma chamada escreve. Toda chamada passa pelo `safeFetch`.

## Decisões do usuário

1. (2026-12-06) **Sem conferência contra o Jira real agora.** Os testes usam respostas falsas, escritas a partir da documentação da API v3 do Jira Cloud. A conferência ao vivo fica registrada em `pendencias.md` (precisa de site, projeto fictício e token do usuário).
2. (2026-12-06) **Sessão autônoma**, com as recomendações abaixo aceitas.

## Decisões técnicas (sessão autônoma, registradas no PR)

- **Só Jira Cloud** (`https://<site>.atlassian.net`, API `/rest/api/3`). Data Center (token pessoal, outra busca) fica fora; pendência registrada.
- **Autenticação:** o Jira Cloud pede e-mail e token (Basic). Para não mudar o banco, a conexão guarda o token como `email:token`. Sem `:`, o token é recusado como `invalid_credential` sem chamar a plataforma. O texto de ajuda vem do registro (`tokenHint` em `ProviderMeta`/`ProviderInfo`), para a tela não citar marca.
- **Testar o token** (`GET /myself`): 200 = `ok`; 401 = `invalid_credential`; 429 = `rate_limited`; 403/404 = `no_access`; outro status = `ProviderError('unavailable')`.
- **Buscar tickets** (`GET /search/jql`, a busca atual do Jira Cloud): se o texto parece uma chave (`ABC-12`), busca por `issuekey`; senão, por `text ~`. O texto entra sempre entre aspas, com `\` e `"` escapados. Até 20 resultados, mais recentes primeiro.
- **Ler um ticket** (`GET /issue/{chave}`): chave validada por expressão regular antes de ir ao caminho; 404 (não existe, ou o token não enxerga: o Jira não distingue) devolve `null`.
- **Listar status** (`GET /project/{chave}/statuses`): nomes únicos, na ordem em que o Jira os traz; 404 = `no_access`.
- **Sem rota nem tela de busca nesta história** (YAGNI): o consumo chega com as histórias de importação e de sync. Aqui o uso real é "Testar conexão".
- **Resposta inesperada** (corpo que não é JSON ou formato errado) vira `ProviderError('unavailable')`; nunca traz texto da plataforma.

## Critérios de aceite

- [x] Toda chamada passa pelo `safeFetch`; o token nunca aparece em erro, log ou resposta.
- [x] "Testar conexão" funciona nas conexões Jira e mostra o estado; o modal de conexão mostra a dica `e-mail:token`.
- [x] Buscar, ler ticket e listar status têm testes com o Jira falso, incluindo caminho malicioso, aspas na busca e resposta estranha.
- [x] A varredura de neutralidade continua verde (marca só em `adapters/`).
- [x] Os cinco portões verdes.

## Fora de escopo

Rotas e telas de busca, regras, sync, webhooks, Jira Data Center, conferência com o Jira real.

## Plano

1. **Porta de tarefas** em `adapters/types.ts` (`TrackerProvider`, `TicketInfo`, `isTrackerProvider`) e `tokenHint` no registro e em `shared`.
2. **Adaptador** `adapters/jira/jira-tracker-provider.ts`, TDD com `safeFetch` falso.
3. **Registro:** Jira passa a ter adaptador; ajustar testes do registro.
4. **Web:** dica do token vinda do registro.
5. **Integração:** o Jira falso de `fake-providers` já cobre a rota "Testar"; conferir que nada quebra.
6. **Docs:** `pendencias.md`, README da fase.

## Parecer do revisor (2026-12-06)

Veredito: APROVADO (nenhum bloqueante).

| # | Achado | Destino |
|---|---|---|
| 1 | Texto de busca com sintaxe que o Jira recusa (400) aparecia como "indisponível"; quebras de linha sem teste | Corrigido: 400 vira lista vazia, quebras viram espaço; testes |
| 2 | Endereço cadastrado com caminho, consulta ou âncora quebrava a URL; `/myself` com 200 de página errada passava como `ok` | Corrigido: só a origem do endereço é usada; `/myself` precisa trazer `accountId`; testes |
| 3 | Dica do token sumia ao editar a conexão; "somente leitura" não vale para o token do Jira | Corrigido: dica nos dois modos; texto ajustado |
| 4 | Token com e-mail vazio ou sem segredo sem teste | Corrigido: testes |
| 5 | `listStatuses` lança para chave inválida e `getTicket` devolve nulo, sem documentação | Corrigido: comentário na porta |
| 6 | `isTrackerProvider` ainda sem uso | Descartado: pequeno, a próxima história o consome |
