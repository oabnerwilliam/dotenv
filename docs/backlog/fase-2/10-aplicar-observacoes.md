# 10 — Aplicar observações ao ambiente

**Estado:** concluída · **Branch:** `feat/10-aplicar-observacoes` · **Depende de:** 05, 07; fase 1: 09, 10, 11 · **Spec:** fase 2, §5.3, §5.4 (valor detectado × manual), §8, §11 · **Tela:** alterada (seção "Serviços" do drawer: valor detectado e "Restaurar")

Como membro, quero que os deploys avisados pelo pipeline ou lidos da plataforma preencham a branch e a data de cada serviço do ambiente, sem apagar o que eu escrevi à mão, para o board mostrar o que está de fato em cada ambiente.

## O que a história faz

Até a 07, as observações de deploy só eram guardadas e listadas em Configurações. Agora, quando uma observação chega **ligada a um ambiente e a um serviço cadastrados**, ela é aplicada à linha daquele serviço no ambiente:

- O **valor detectado** (branch, data, commit e fonte) é sempre guardado à parte, na própria linha (`environment_services`).
- O **valor visível** (o que o board e o drawer mostram) só muda se a origem dele não for `manual`, ou se a linha estiver vazia (sem branch e sem data). Nesse caso passa a ter a origem da fonte (`pipeline` ou `code`).
- Quando o visível é manual e difere do detectado, o drawer mostra o detectado ao lado, com **Restaurar**: o visível volta a ser o detectado e a origem passa para a fonte. Editar à mão continua marcando `manual` (spec §5.4).
- Nada muda uso, reserva, bloqueio nem ticket (status automático é da história 12).

## Decisões do usuário (2026-12-08)

1. **Histórico:** toda aplicação que muda a branch ou a data visível gera um evento `edited` sem autor, com a origem da fonte. Deploy repetido não gera nada.
2. **Vazio recebe:** serviço sem branch e sem data começa no automático; só um valor digitado fica protegido.
3. **Teto por fonte:** 500 avisos e 500 leituras por projeto.
4. **Igual vira automático:** se o deploy detectado traz exatamente a branch que estava digitada à mão, o serviço volta sozinho ao automático (a data e a origem passam a ser as do deploy), sem precisar de Restaurar.
5. Sessão autônoma até o merge.
6. (Na revisão) A spec §11 foi atualizada: o aviso do pipeline passa a mudar branch e data no automático. O risco do token vazado fica na pendência da 05, para o limite de requisições entrar com a infra em VPS.
7. (Decisão técnica da revisão, não do usuário) O mesmo commit na mesma branch do detectado é o mesmo deploy (sem evento, sem data nova); o aviso toma o lugar da leitura como fonte, nunca o contrário. Branch acima de 200 caracteres não é aplicada. **Ajustada em 2026-12-10 pela [chore 07](../chore/07-redeploy-e-mesmo-deploy.md):** o mesmo commit na mesma branch só é "o mesmo deploy" quando as fontes são diferentes e as horas estão a até 10 minutos uma da outra. Da mesma fonte, qualquer hora posterior é deploy novo (redeploy), com o fluxo completo.

Os dois modos de cada serviço: **automático** (origem `pipeline` ou `code`; cada deploy novo muda a tela) e **manual** (origem `manual`; o deploy só atualiza o detectado). Editar à mão leva ao manual; Restaurar, ou um deploy da mesma branch, volta ao automático.

## Regras da aplicação (puras, em `packages/shared`)

`aplicarObservacao(linha, observacao)` devolve a linha nova e as mudanças:

1. **Mais novo vence:** só aplica se `deployedAt` da observação for posterior ao detectado guardado. Uma observação atrasada (chegou depois, mas é mais antiga) não volta o ambiente no tempo.
2. **O aviso vence a leitura do mesmo deploy:** se o detectado veio da leitura (`code`) e chega o aviso do pipeline com o mesmo commit (por prefixo, como na 07) **dentro da janela de 10 minutos** (chore 07), o detectado passa a ser o do aviso, mesmo que a hora dele seja um pouco anterior. Fora da janela, e mais novo, é um redeploy.
3. **Manual nunca é sobrescrito**, salvo vazio (sem branch e sem data) ou quando a branch detectada é igual à manual (decisão 4).
4. Sem mudança real no visível: nenhum evento, nenhuma `version` a mais.

## Decisões técnicas

- **Banco:** quatro colunas novas em `environment_services`: `detected_branch`, `detected_deployed_at`, `detected_commit`, `detected_origin` (enum `origin`, nulo). Sem tabela nova; o RLS de `environment_services` vale.
- **Onde aplica:** um `ObservationApplier` chamado **dentro da mesma transação** que grava a observação, nas duas entradas (`IngestService` e `DeployReaderService`), com o projeto travado (`lockProject`). Só as observações **inseridas de fato** (`createManyAndReturn` com `skipDuplicates`), em ordem de `deployedAt`. Ambiente arquivado ou observação sem correspondência: guardada, não aplicada.
- **Duplicata aviso × leitura (pendência da 07):** a conferência "o aviso já contou este deploy?" passa para dentro da transação, com o projeto travado; o aviso também trava o projeto. As duas entradas ficam em série por projeto, e a janela some.
- **Histórico:** cada aplicação que muda o visível grava um evento `edited` sem autor, com a origem da fonte (`pipeline`/`code`) e as mudanças de branch e data. O `HistoryRow` já mostra a `OriginTag`; o texto fica "Editado · branch de `api`: `feat/X-1`". Chave de deduplicação do evento = id da observação.
- **`version`:** aplicar ao visível incrementa a `version` do ambiente (ADR 0006): quem estava com o formulário aberto recebe o aviso de conflito em vez de apagar o deploy sem ver. Só o detectado mudando não incrementa.
- **Restaurar:** `POST projects/:project/environments/:slug/services/:serviceId/restore` `{ version }`, qualquer membro (como editar). Recusa com 409 se a versão é velha ou se não há detectado. Evento `edited` com o autor e origem `manual` (foi uma pessoa que pediu); o dado em si passa a ter a origem da fonte.
- **Teto de observações (pendências da 05 e da 07):** a poda passa a ser **por fonte**: 500 avisos e 500 leituras por projeto. Um token de ingestão vazado não apaga as leituras, e deploys efêmeros da plataforma não apagam os avisos. Como o ambiente guarda o detectado na própria linha, a poda já não apaga o estado de nenhum ambiente.
- **Visão:** `EnvironmentServiceView` ganha `detected: { branch, deployedAt, origin } | null`.
- **Observações antigas** (antes desta história) não são reaplicadas: não há dados reais.

## Tela

Seção "Serviços" do drawer (`ServicesTable`): na linha cujo visível é manual e difere do detectado, abaixo da branch, uma linha "Detectado: `feat/X-1` · há 2 h" com a `OriginTag` da fonte e o botão **Restaurar** (≥ 44px, com o nome do serviço no rótulo acessível). Restaurando: estado enviando; conflito de versão e falha usam os avisos que já existem (histórias 19 e 20). Design: adaptar `App-Drawer.html` num novo `App-Drawer-Detectado.html` (desktop e 375px, só tokens existentes).

## Critérios de aceite

- [x] Aviso ou leitura ligados a um ambiente preenchem branch e data de um serviço vazio ou automático, com a origem da fonte, e geram um evento sem autor.
- [x] Valor manual nunca é sobrescrito; o detectado aparece ao lado com "Restaurar", que volta ao detectado, gera evento e muda a origem.
- [x] Observação mais antiga que a aplicada não muda nada; o aviso do mesmo deploy substitui a leitura, em qualquer ordem de chegada.
- [x] Aviso e leitura simultâneos do mesmo deploy não geram duas observações nem dois eventos.
- [x] A poda é por fonte; o estado do ambiente sobrevive à poda.
- [x] Ambiente arquivado, reservado ou bloqueado: reserva, bloqueio e uso não mudam (branches e datas, sim, exceto arquivado).
- [x] Restaurar: isolado por equipe, recusa versão velha e linha sem detectado.
- [x] Tela cobre detectado igual (nada aparece), divergente, enviando, conflito e falha; teclado; 375px; branch longa.
- [x] Varredura de neutralidade verde; os cinco portões verdes.

## Ajustes da implementação (sessão autônoma)

- Restaurar recusa com `STATE_CHANGED` (o mesmo de liberar e desbloquear), não `VERSION_CONFLICT`: é um botão, não um formulário, e a tela já trata esse código atualizando o board e avisando "O ambiente mudou enquanto você decidia".
- O nome acessível do botão é fixo ("Restaurar a branch de :serviço") e o texto visível vira "Restaurando…" durante o envio; depois do sucesso o foco vai ao nome do serviço na tabela.
- O limite passou a se chamar `OBSERVATIONS_PER_SOURCE`, e o texto do painel "Aviso do pipeline" deixou de dizer que os deploys não mudam o board (no app e nas três telas de design).
- A ingestão trava o projeto antes de gravar; projeto arquivado entre a conferência do token e a trava responde como token inválido.

## Pendências trazidas para esta história

- Duplicata entre aviso e leitura na janela curta (07, revisão).
- Ambientes efêmeros dividem o teto com os avisos (07).
- Token de ingestão vazado apaga o histórico legítimo de avisos (05): resolvido em parte pela poda por fonte; o limite de requisições por token continua na pendência.

## Fora de escopo

- Status automático (uso "em uso" por deploy) e liberação automática: história 12.
- Indicador e erro de sync no board, estado vazio com "Importar": história 13.
- Detectado nos campos de ticket, Dev e QA: história 11 (ticket) e sem fonte hoje (Dev, QA).
- Resolver a branch de um deploy cujo `ref` é commit.

## Plano

1. Contrato e regra pura (`packages/shared`): `aplicarObservacao`, `detected` na visão, `restoreServiceSchema`. TDD.
2. Banco: migração com as quatro colunas.
3. API: `ObservationApplier`; ingestão e leitura gravam e aplicam na mesma transação travada; conferência do aviso dentro dela; poda por fonte; `toView` com `detected`; rota Restaurar. Integração em `apps/api/test/`.
4. Design: `App-Drawer-Detectado.html` e `SCREENS.md`.
5. Web: linha do detectado e "Restaurar" no `ServicesTable`, `useRestoreService`.
6. e2e: aviso preenche o board; manual + aviso mostra o detectado e Restaurar.
7. Docs: README da fase, pendências, esta história.
