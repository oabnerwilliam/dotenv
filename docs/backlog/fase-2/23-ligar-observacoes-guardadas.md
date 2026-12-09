# 23 — Ligar deploys guardados a ambientes e serviços novos

**Estado:** a implementar (última da fila; era a 18 até 2026-12-09) · **Branch:** `feat/f2-23-ligar-observacoes-guardadas` · **Depende de:** 09, 10 · **Spec:** fase 2, §5.3, §8 ("Importação"), §11 · **Tela:** sem mudança

Como membro, quero que um ambiente ou serviço cadastrado depois do deploy já apareça com a branch e a data desse deploy, para o board não nascer vazio logo depois de importar o projeto.

## O problema (encontrado depois da 10)

A ligação de uma observação ao cadastro (`environmentId`, `serviceId`) é feita só quando ela chega: `matchEnvironment`/`matchService` na ingestão e `onlyMatch` na leitura. Quem é cadastrado depois nunca recebe as observações já guardadas.

- **Fluxo principal (importação, história 09):** importam-se os serviços; o leitor lê os deploys dos últimos 7 dias de cada um (primeira leitura) e os grava **sem ambiente**, porque os ambientes ainda não foram importados. Importados os ambientes, nada é ligado, e o leitor não relê: a leitura seguinte começa uma hora antes da última. O board fica vazio até o próximo deploy de cada ambiente.
- **Ambiente criado depois do deploy:** o pipeline avisa o deploy do `chocolate`; a pessoa cria o `chocolate` em seguida; o aviso continua "sem correspondência".
- **Serviço criado depois do aviso:** o aviso do pipeline de um serviço ainda não cadastrado fica sem `serviceId` para sempre (a leitura não tem esse problema: ela já sabe o serviço).

## O que a história faz

Sempre que o cadastro passa a responder por um nome, as observações do projeto **ainda sem ligação** com esse nome são ligadas a ele e aplicadas ao ambiente, pela mesma regra da 10.

- **Gatilhos**, na mesma transação da escrita, com o projeto travado (`lockProject`):
  - ambiente criado à mão (`EnvironmentsService.create`) ou importado (`createMany`);
  - ambiente com nome ou "ambiente no pipeline" alterado (`update`);
  - serviço criado à mão (`ProjectServicesService.create`) ou importado (`createFromRepositories`);
  - serviço com nome ou repositório alterado (`update`).
- **Ligação:** observações do projeto com `environmentId` (ou `serviceId`) nulo cujo `environmentName` (ou `serviceName`) corresponde, pela mesma regra de hoje (`onlyMatch` sobre `environmentCandidates` e os serviços, sem diferenciar caixa). Nome que corresponde a mais de um cadastro continua sem ligação (não se adivinha).
- **Nunca troca de dono:** observação já ligada a outro ambiente ou serviço não muda.
- **Aplicação:** as observações recém-ligadas que agora têm ambiente **e** serviço passam ao `ObservationApplier`, **todas, em ordem de `deployedAt`** (decisão 1). Cada uma que muda branch ou data gera seu evento `edited` sem autor, com a origem da fonte; a mais nova termina no board.

## Decisões do usuário (2026-12-08)

1. **Histórico:** todos os deploys guardados entram, em ordem, um evento por deploy que muda o visível (não só o mais recente).
2. **Alcance:** ambientes e serviços.
3. Numeração 23 (era 18; renumerada em 2026-12-09 para o fim da fila), sem ordem fixa em relação às histórias 11 a 17: o usuário escolhe quando fazê-la.

## Decisões técnicas (a conferir no planejamento)

- **Ordem no Histórico:** o `ObservationApplier` grava todos os eventos com `occurredAt = now`; com vários eventos do mesmo par no mesmo instante, o Histórico os ordena pelo id (aleatório) e a sequência sai embaralhada. Ver se basta um `occurredAt` crescente por evento (ex.: `now` + índice em ms) ou se o evento deve guardar o `deployedAt`. Vale também para a 10 (leitura com vários deploys numa rodada).
- **Volume:** o teto de 500 observações por fonte limita a busca; a ligação só olha as sem ligação do projeto.
- **Sem migração:** as colunas já existem. Talvez um índice parcial em `deploy_observations (project_id) WHERE environment_id IS NULL`, se a consulta pedir.
- **Onde fica:** uma função em `pipeline-notice/observations.ts` (ou um método do `ObservationApplier`), chamada pelos dois serviços de cadastro; o `ObservationApplier` passa a ser injetado em `EnvironmentsService` e `ProjectServicesService`.
- **Versão:** a aplicação incrementa a `version` do ambiente como na 10. No ambiente recém-criado ninguém tem formulário aberto; no renomeado, quem estiver editando recebe o aviso de conflito.
- **Resposta da criação:** o ambiente devolvido já vem com as branches aplicadas (o board e o drawer mostram de primeira).
- **Configurações:** o painel "Aviso do pipeline" passa a mostrar as observações ligadas como "com correspondência"; sem mudança de tela.

## Critérios de aceite

- [ ] Deploy (aviso ou leitura) do `chocolate` antes de o ambiente existir: ao criar o `chocolate`, a branch e a data aparecem no board, com evento sem autor.
- [ ] Importar serviços, esperar a leitura, importar ambientes: os ambientes importados nascem com os deploys lidos.
- [ ] Vários deploys guardados do mesmo serviço: um evento por deploy que muda o visível, na ordem em que aconteceram; o board mostra o mais novo.
- [ ] Renomear o ambiente ou mudar o "ambiente no pipeline" liga as observações sem ligação do nome novo; observações já ligadas não mudam de ambiente.
- [ ] Aviso de serviço não cadastrado: ao criar (ou renomear, ou trocar o repositório de) um serviço com esse nome, o aviso é ligado e aplicado.
- [ ] Nome ambíguo (dois cadastros) continua sem ligação.
- [ ] Valor manual continua protegido (regras da 10); reserva, bloqueio e uso não mudam.
- [ ] Isolado por equipe e por projeto: observação de outro projeto nunca é ligada.
- [ ] Os cinco portões verdes.

## Fora de escopo

- Reaplicar observações gravadas antes da 10 em ambientes que já existiam (não há dados reais).
- Desarquivar ambiente (não existe hoje).
- Status automático e liberação: história 12.

## Plano

1. Regra de ligação (pura onde der) e testes.
2. API: ligação + aplicação nos gatilhos de ambiente e serviço, na transação travada; ordem dos eventos no Histórico. Integração em `apps/api/test/`.
3. e2e: aviso do `chocolate`, criar o ambiente, o board mostra a branch.
4. Docs: README da fase, roteiro, esta história.
