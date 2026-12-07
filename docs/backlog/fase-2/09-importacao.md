# 09 — Importação de serviços e ambientes

**Estado:** concluída · **Depende de:** 03, 06 · **Spec:** fase 2, §8 ("Importação"), §7 (telas), §11 · **Tela:** alterada (botões e modais "Importar da plataforma" em Serviços e Ambientes)

Como membro, quero que o .env sugira os repositórios e os ambientes que a plataforma já tem, para cadastrá-los de uma vez em vez de digitar um a um.

## O que a história faz

- **Serviços:** lista os repositórios da conexão de código do projeto (a rota `GET repositories` já existe); a pessoa marca os que quer e a API cria os serviços. Nome = nome do repositório; branch base = branch padrão do repositório; repositório estruturado (id e endereço).
- **Ambientes:** a API pergunta à plataforma, para cada serviço do projeto que tem repositório, quais ambientes ele tem (`listEnvironments`, que já existia sem rota), junta os nomes sem repetir e sugere. A pessoa marca, escolhe o **tipo por linha** (começa em "Interno") e confirma. Nome do ambiente e "ambiente no pipeline" recebem o nome da plataforma.
- **Nada é criado sem confirmação.** A criação é tudo ou nada, respeita os limites (50 serviços, 50 ambientes ativos) e grava um evento `environment_created` por ambiente.

## Decisões do usuário (2026-12-06)

1. O tipo de cada ambiente importado é escolhido **por linha**.
2. Os ambientes sugeridos vêm **dos repositórios dos serviços do projeto** (importa-se primeiro os serviços, depois os ambientes). Sem escolher repositório avulso.
3. Sessão autônoma.

## Decisões técnicas (registradas no PR)

- **Quem pode:** qualquer membro, como o cadastro manual de serviços e ambientes (o `TeamGuard` já exige equipe). Só **lê** a plataforma, pela conexão que o admin escolheu.
- **Rotas** (módulo próprio `import`, todas filtradas pela equipe de `@CurrentMember()`):
  - `POST projects/:project/import/services` `{ repositories: [externalId] }`: a API **relê a lista da plataforma** e usa os dados dela (nome, endereço, branch); o corpo só diz quais. Id que a plataforma não lista, ou lista incompleta que não o contém: recusa, sem criar nada. Repositório já cadastrado como serviço é ignorado (volta em `skipped`).
  - `GET projects/:project/import/environments`: `{ environments: [{ name, services: [nomes], imported }], failed: [nomes de serviço], ignored }`. `imported` = já existe ambiente ativo com esse nome ou esse "ambiente no pipeline" (sem diferenciar caixa). `failed` = serviços cuja plataforma não respondeu (a lista segue com o que veio). `ignored` = nomes que não servem como nome de ambiente (fora das regras de texto).
  - `POST projects/:project/import/environments` `{ items: [{ name, type, pipelineEnvironment }] }`: passa pelo mesmo `environmentInputSchema` do cadastro manual.
- **Nome do serviço repetido ou longo:** o nome do repositório é cortado em 40 caracteres e, se já existe, ganha ` 2`, ` 3`… (a coluna tem índice único sem diferenciar caixa).
- **Leituras à plataforma:** no máximo 3 ao mesmo tempo, 15 s cada, só pelo adaptador (`safeFetch`); falha vira `failed`, nunca derruba a lista; erro de token vira mensagem em português sem texto da plataforma.
- **Adaptador:** sem mudança (`listEnvironments` e `defaultBranch` já existem). A varredura de marcas continua verde: o núcleo só fala em "plataforma".

## Critérios de aceite

- [x] Importar serviços cria os escolhidos, com branch base padrão do repositório; repetidos são ignorados; passar de 50 recusa tudo.
- [x] Importar ambientes cria os escolhidos com o tipo escolhido, `pipelineEnvironment` igual ao nome e um evento por ambiente; passar de 50 ou repetir nome recusa tudo.
- [x] A sugestão de ambientes une os serviços sem repetir, marca os já cadastrados e mostra os serviços que falharam.
- [x] Equipe errada ou projeto de outra equipe: não encontrado; nenhuma chamada à plataforma com a credencial de outra equipe.
- [x] Sem conexão de código ou sem serviço com repositório: mensagem clara, sem erro 500.
- [x] Tela: estados carregando, vazio, erro, desativado e foco; só teclado; 375px; texto longo.
- [x] Os cinco portões verdes.

## Fora de escopo

Importar de repositório avulso, importar status de ticket, qualquer mudança no que o board mostra, webhooks.

## Plano

1. Contrato em `packages/shared/src/import.ts` (schemas e tipos) com testes.
2. API: `EnvironmentsService.importMany` e `ProjectServicesService.importMany` (escrita em transação com o projeto travado); `ImportService` e `ImportController` (módulo `import`).
3. Testes: unitários, integração (`apps/api/test/import.int-spec.ts`, plataforma falsa), isolamento entre equipes.
4. Design: `App-Importar-*.html` e `SCREENS.md`.
5. Web: botões nos painéis, `ImportServicesModal`, `ImportEnvironmentsModal`, hooks.
6. Conferência no navegador e e2e; docs (README da fase, esta história).

## Pareceres da revisão (2026-12-06)

Parecer do revisor: **APROVADO**, sem bloqueantes nem importantes. Destino de cada sugestão:

| Sugestão | Destino |
|---|---|
| Mensagem de repositório não listado não dizia que a lista veio incompleta | **Corrigido no PR** (mensagem própria; teste) |
| "Já é serviço" comparava o caminho com igualdade exata na API e sem caixa na tela | **Corrigido no PR** (API compara sem diferenciar caixa; teste) |
| Falta teste do tempo limite de 15 s da leitura de ambientes | **Registrado** em `docs/backlog/pendencias.md` |
| `listRepositories` pode vir do cache de 1 minuto | **Descartado**: o conteúdo vem sempre da plataforma, nunca do corpo; no máximo 1 minuto de atraso |

## Conferência no navegador

`e2e/import.spec.ts`: só teclado (Enter e Espaço), botão desativado sem perder o foco, foco de volta ao botão que abriu, 375px sem rolagem lateral, alvos de 44px e acessibilidade. A plataforma é interceptada no navegador. Capturas em `test-results/homologacao/09-*.png`. A caixa de seleção nasceu com 20px e foi trocada por um alvo de 44px (a nativa, invisível, sobre o desenho).
