# 19 — Ticket pela branch deployada

**Estado:** concluída · **Branch:** `feat/19-ticket-pela-branch-deployada` · **Depende de:** 10, 11 · **Antes de:** 12 · **Spec:** fase 2, §5.4 (detectado × manual), §6 (regex do ticket por projeto), §7 (consistência), §11 · **Tela:** alterada (aviso no drawer)

Como pessoa da equipe, quero que o ambiente ganhe sozinho o ticket da branch que foi deployada nele, para não precisar digitá-lo e para a liberação pelo status do ticket (história 12) ter um ticket para acompanhar.

> **Desde a [26](26-liga-desliga-das-automacoes.md):** não preenche em ambiente livre e respeita a opção "Preencher o ticket pela branch" do projeto.

## O que a história faz

1. **Preenche o ticket vazio.** Quando um deploy (aviso do pipeline ou leitura da plataforma) muda a branch visível de um serviço, a API procura o ticket nas branches visíveis dos serviços do ambiente, com a regex do projeto. Se o ambiente está **sem ticket** e os serviços apontam para **um único ticket**, ele é gravado no ambiente.
2. **Nunca troca um ticket que já existe.** Ticket digitado, escolhido na busca ou preenchido por um deploy anterior fica como está.
3. **Avisa quando não combina.** O drawer mostra um aviso quando:
   - o ambiente tem ticket e algum serviço está numa branch de **outro** ticket;
   - o ambiente está sem ticket e os serviços estão em **tickets diferentes** (por isso não foi preenchido).
4. **Com conexão de tarefas**, o ticket preenchido segue o gerenciador (origem `tracker`): título e status chegam pela consulta periódica da história 11, que passa a rodar logo na rodada seguinte do agendador (até 30 s).

## Decisões do usuário (2026-12-09)

1. **Só preenche ticket vazio**, mesmo quando o ticket atual veio de um deploy anterior: um deploy de outro ticket vira aviso, e a pessoa troca em Editar.
2. **O aviso aparece no drawer e no card do board.**
3. **Sessão autônoma** até o merge.

## Decisões técnicas

- **Regra pura em `packages/shared`** (`ticket-from-deploy.ts`):
  - `ticketsDasBranches(servicos, extrair)`: os tickets distintos das branches visíveis, na ordem dos serviços, ignorando o serviço na própria branch base (neutro, como na consistência) e branch acima de `BRANCH_MAX`.
  - `ticketParaPreencher(ticketDoAmbiente, tickets)`: a chave a gravar ou `null` (ambiente com ticket, nenhum ticket ou mais de um).
  - `avisoDeTicket(ticketDoAmbiente, tickets)`: `{ tipo: 'outro', tickets }` (os que diferem do ambiente), `{ tipo: 'varios', tickets }` ou `null`. Comparação em maiúsculas, como o extrator.
- **Onde preenche:** no `ObservationApplier`, na mesma transação travada que aplicou os deploys, depois da aplicação, só nos ambientes cuja branch visível mudou nesta rodada. Assim vale para as duas entradas e para a história 23, que reaproveita o aplicador. A gravação usa `updateMany` com `ticketKey: null` na condição (nunca sobrescreve).
- **Quais branches contam:** as visíveis (o que a tela mostra), manuais ou automáticas. O gatilho é o deploy; a regra olha o ambiente inteiro.
- **Origem e histórico:** sem conexão de tarefas com leitura, origem da fonte (`pipeline` ou `code`), só a chave (título e status vazios). Com ela, origem `tracker` e `tickets_tried_at` do projeto vai a nulo, para a consulta periódica ler logo. Evento `edited` sem autor, com a origem da fonte, e a mudança `ticketKey`, no mesmo evento das mudanças de branch quando é a mesma observação (chave de deduplicação já existente). A `version` do ambiente já sobe com a branch.
- **Ticket que não existe no gerenciador:** fica só com a chave (a consulta deixa como está quando a plataforma responde "não existe", decisão da 11).
- **Estado do ambiente:** preenche em qualquer estado, menos arquivado. Uso, reserva e bloqueio não mudam (status automático é da 12). **Desde a 25:** com reserva aberta (mesmo sob bloqueio) o deploy não preenche o ticket; ele chega pelo "Usar" ou pelo vencimento da reserva.
- **Aviso derivado, sem coluna nova:** `EnvironmentView` ganha `ticketNotice` calculado no `toView` com o extrator do projeto, que já é criado uma vez por resposta.
- **Editar sem mexer no ticket mantém a origem dele:** hoje, editar só o Dev de um ambiente cujo ticket veio de um deploy passaria o ticket a `manual`. `ticketToSave` passa a manter a origem gravada (`pipeline`/`code`) quando chave, título e status chegam iguais e sem ligação.
- **Vazio é sem chave, sem título e sem status** (revisão): um status digitado sozinho também é ticket e não é apagado.
- **Apagar o ticket na edição leva o status** (correção de 2026-12-25): com os campos separados no modal (história 30 e o `#156`), apagar chave e título deixava o status gravado, e o deploy seguinte não preenchia o ticket. A API o apaga quando o ambiente tinha chave ou título e a edição tira os dois (`dropOrphanStatus`). Ambiente que já estava assim precisa ter o status apagado à mão.
- **Versão:** o preenchimento sobe a `version` também no caso raro em que a branch vai e volta na mesma rodada e o visível termina igual (revisão).
- **Restaurar** (história 10) não preenche o ticket: é ação de pessoa, e quem restaura pode editar o ticket na mesma hora.

## Tela

Drawer, no topo do corpo, depois do aviso "Serviços divergentes" (`Note`, `TriangleAlert`):
- **"Deploy em outro ticket"**: "Fora do ticket do ambiente (`PAY-88`): `batch` em `PAY-91`. Para trocar o ticket, use Editar."
- **"Ticket não preenchido"**: "Os serviços estão em tickets diferentes: `ui`, `server` e `menu` em `PAY-88`; `batch` em `PAY-91`. Escolha o ticket em Editar."

No card do board, uma linha curta depois da frase de divergência, no mesmo estilo (`text-[13px] text-bloqueado`, sem ícone, como ela): "Serviço em outro ticket: `PAY-91`." ou "Serviços em tickets diferentes: `PAY-88` e `PAY-91`." (até duas chaves, depois "mais n"; singular ou plural pelo número de serviços). Um componente só (`TicketNotice`) dá as palavras ao card e ao drawer.

Chaves e nomes de serviço em mono. Design: `App-Drawer-Ticket-Deploy.html` (os dois avisos, desktop e 375px, chaves longas), a partir de `App-Drawer-Divergencia.html`, e `App-Drawer-Ticket-Varios.html` (sem ticket e tickets diferentes; as duas telas trazem o board ao fundo com o card do aviso), só tokens existentes; `SCREENS.md` e `COMPONENTS.md`.

## Critérios de aceite

- [x] Deploy numa branch com ticket preenche o ticket vazio do ambiente, com evento sem autor e a origem da fonte.
- [x] Ambiente com ticket (de qualquer origem) nunca tem o ticket trocado por deploy; o drawer avisa quando um serviço está em outro ticket.
- [x] Serviços em tickets diferentes: não preenche e o drawer mostra os tickets.
- [x] Serviço na própria branch base não conta; branch sem ticket não conta.
- [x] Com conexão de tarefas: origem `tracker`, e título e status chegam pela consulta seguinte.
- [x] Ambiente arquivado não muda; uso, reserva e bloqueio não mudam.
- [x] Editar só Dev ou QA não muda a origem do ticket preenchido pelo deploy.
- [x] Isolamento por equipe (o aplicador já filtra por projeto; teste de integração).
- [x] Tela: os dois avisos no drawer e no card, teclado, 375px, chave e nome longos.
- [x] Varredura de neutralidade verde; portões verdes.

## Fora de escopo

Trocar o ticket automático por deploy em outro ticket; liberação pelo status do ticket (12); indicador de sync no board (13); ticket vindo de Restaurar.

## Plano de implementação

### Contrato (`packages/shared`)
1. `ticket-from-deploy.ts` com as três funções e testes em `__tests__/ticket-from-deploy.test.ts`.
2. `ticketNoticeSchema` em `board.ts` e `ticketNotice` na `EnvironmentView`.
   - Commit: `feat(shared): ticket pela branch deployada`

### API
3. `toView` calcula `ticketNotice`. Teste de unidade.
4. `ObservationApplier` preenche o ticket (precisa do projeto: `ticketRegex` e a conexão de tarefas; `ProviderRegistry` para saber se ela tem leitura). Integração em `apps/api/test/` (aviso e leitura preenchem; não troca; vários tickets; base neutra; com conexão de tarefas vira `tracker` e zera `tickets_tried_at`; arquivado; isolamento).
5. `ticketToSave` mantém a origem do ticket automático sem mudança. Integração em `environment-edit.int-spec.ts`.

### Design
6. `App-Drawer-Ticket-Deploy.html`, `App-Drawer-Ticket-Varios.html`, `SCREENS.md` e `COMPONENTS.md`.

### Web
7. `TicketNotice` (card e drawer) no `EnvCard` e no `EnvironmentDrawer`. Testes de comportamento.
8. e2e: aviso do pipeline numa branch com ticket preenche o ticket no board e no drawer.

### Fim
9. Docs (README da fase, esta história), portões, revisor, PR. **Feito:** `pnpm gates` com os specs da área verde; revisor pediu mudança (status digitado sozinho era apagado), corrigida com teste; sugestões com destino no PR.
