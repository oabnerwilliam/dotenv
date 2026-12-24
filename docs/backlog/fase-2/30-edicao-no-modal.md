# 30 — Editar os campos direto no modal do ambiente

**Estado:** concluída (2026-12-24, [PR #156](https://github.com/oabnerwilliam/dotenv/pull/156); plano aprovado em 2026-12-23, telas em 2026-12-24) · **Branch:** `feat/f2-30-edicao-no-modal` · **Depende de:** chore 15 (modal, concluída); depois da 25 · **Spec:** fase 1, §7; [modal do ambiente](../../superpowers/specs/2026-12-17-env-modal-ambiente-design.md) · **ADR:** [0016](../../adr/0016-edicao-campo-a-campo.md) · **Tela:** alterada (modal do ambiente, mudança grande) · **Só front** · **Pedido do usuário em 2026-12-23**

Como pessoa da equipe, quero clicar num dado do ambiente e editá-lo ali mesmo, como no Jira, para não abrir um formulário com todos os campos só para trocar um.

## Decisões (usuário, 2026-12-23)

1. Editável ao clicar, direto no modal, tudo o que o "Editar" altera hoje: ticket, status do ticket, Dev, QA, branch e data de deploy de cada serviço e o uso.
2. **O botão "Editar" e o formulário saem.**
3. **O uso (Livre ou Em uso) é trocado clicando no status**, na lateral. Muda a decisão 3 da spec do modal ("o status só mostra").
4. **Enter ou escolher na lista salva; Esc cancela; clicar fora salva** o que foi alterado.
5. Nota da reserva, motivo e previsão do bloqueio continuam sem edição.
6. **Sem botões de salvar e cancelar** no campo, como no Jira (2026-12-24, ao ver as telas). Botões só quando há o que decidir: na falha ("Tentar de novo" e "Descartar") e na disputa ("Salvar o meu" e "Manter o atual"). No toque, onde não há Esc, o que foi digitado salva ao sair do campo.
7. **"Usar", "Está em uso" e "Restaurar" com um campo alterado aberto** (2026-12-24): o campo é salvo e em seguida a ação é feita, num clique só. Se o salvamento falhar, a ação não é feita. Os três conferem a versão do ambiente, e sem isso seriam recusados com "o ambiente mudou".

### Escolhas do plano

- A linha "Branch" de "Ligado a" é só leitura: a edição é na tabela "Serviços", logo abaixo.
- Com o ticket ligado ao gerenciador, o status do ticket é só leitura ("Vem do gerenciador de tarefas"). "Digitar à mão" no campo do ticket desliga.
- Em ambiente reservado ou bloqueado, o menu do status avisa que muda o uso que fica **por baixo**.
- Cada campo salvo grava um evento "Editado" no Histórico.
- Fechar o modal com um campo alterado salva antes; se o envio falhar, o modal continua aberto com o erro.
- Outra pessoa mudou o mesmo campo: aviso no campo com o valor atual, "Salvar o meu" ou "Manter o atual" ([ADR 0016](../../adr/0016-edicao-campo-a-campo.md)).

**Limite conhecido:** voltar no navegador ou recarregar a página com um campo aberto perde o digitado.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, uma tarefa por vez, com TDD; o `revisor` confere no fim. Passos com `- [ ]`. O app continua utilizável a cada tarefa: o formulário só sai na tarefa 6.

**Meta:** cada dado editável do modal vira um campo que se edita no lugar.

**Arquitetura:** o `PATCH …/details` de hoje, com o ambiente inteiro e um campo trocado, montado na hora do envio. Funções puras leem e escrevem um campo; um hook envia e trata a disputa; um componente alterna valor e editor.

**Tecnologias:** React, React Query 5 (mutações em fila por `scope`), Radix (menu), Vitest, Playwright.

### Restrições globais

- Nada muda em `apps/api` nem em `packages/shared`.
- Qualquer membro edita, como hoje. "Em uso exige Dev" continua valendo na passagem de livre para em uso.
- Elementos semânticos: o valor editável é um botão com nome "Editar :campo: :valor" (o valor que se vê faz parte do nome, WCAG 2.5.3; ajustado na implementação); alvos ≥ 44px; só tokens existentes; pt-BR.
- Os campos usam o `TicketField` e o `PersonField` de hoje.

### Foco da revisão

1. Outra pessoa muda o mesmo campo com o editor aberto: aviso, nunca sobrescrita calada (tarefa 2).
2. Um deploy chega durante a digitação: salva sem conflito (tarefa 2).
3. Esc com a lista de sugestões aberta fecha só a lista; o seguinte cancela o campo; o terceiro fecha o modal (tarefa 2).
4. Fechar o modal com um campo inválido alterado: fica aberto, com o erro (tarefa 6).
5. Toque em 375px: escolher na lista não conta como "clicar fora" (tarefas 2 e 3).

### Tarefa 1 — Telas (**param para aprovação antes do código**)

- [x] Novas versões de `docs/design/screens/App-Ambiente*.html`: valor em repouso, com foco e no toque; editor aberto, enviando, erro e disputa; menu do status (livre, reservado, bloqueado); ticket ligado e digitado; célula de branch e de data; sem o botão "Editar"; desktop e 375px.
- [x] Mostrar ao usuário e esperar.
- [x] Commit: `docs(design): edição dos campos no modal do ambiente`

### Tarefa 2 — Base, com Dev e QA

**Arquivos:** criar `features/environment/inline/` com `editableFields.ts`, `useFieldSave.ts` e `InlineField.tsx` (testes em `__tests__/`); alterar `DetailsPanel.tsx`.

**Produz:**

```ts
export type FieldId =
  | { kind: 'ticket' | 'ticketStatus' | 'dev' | 'qa' | 'usage' }
  | { kind: 'branch' | 'deployedAt'; serviceId: string };
readField(environment: EnvironmentView, field: FieldId): unknown;
writeField(values: EditValues, field: FieldId, next: unknown): EditValues;
sameValue(field: FieldId, a: unknown, b: unknown): boolean;
// `seen`: o valor quando o editor abriu.
useFieldSave(environment, onReload): (field, seen, next) => Promise<
  { status: 'saved' } | { status: 'taken'; current: unknown } | { status: 'failed'; message: string }
>;
```

- [x] Testes (falhando) do envio: corpo inteiro com um só campo trocado e a `version` atual; outro campo mudado por fora não é desfeito; mesmo campo mudado por fora → nenhum pedido e `taken`; 409 → recarrega e reenvia uma vez; dois envios seguidos saem em fila e o segundo leva o primeiro; valor igual não envia; erro da API e prazo estourado viram `failed`.
- [x] Testes (falhando) do `InlineField`: clique ou Enter abre com foco no controle; Enter e clicar fora salvam, sem botões; Esc descarta sem fechar o modal; o foco volta ao valor; falha mantém o editor com o digitado, com "Tentar de novo" e "Descartar"; na disputa, "Salvar o meu" e "Manter o atual".
- [x] Testes (falhando) em Dev e QA: escolher um membro salva; "Restaurar" continua; vazio também abre.
- [x] Testes (falhando) das ações (decisão 7): com o Dev alterado e aberto, "Usar" salva e depois usa, com a versão nova; "Restaurar" e "Está em uso" também; se o salvamento falha, a ação não é pedida.
- [x] Implementar (conferir `scope` na documentação da versão instalada do React Query); testes em PASS.
- [x] Commit: `feat(web): Dev e QA editáveis no modal`

### Tarefa 3 — Ticket e status

**Arquivos:** `LinkedSection.tsx`.

- [x] Testes (falhando): escolher um ticket na busca salva ligado; digitar chave e título salva ao sair do editor inteiro, não ao passar de um campo ao outro; "Digitar à mão" desliga; ticket inexistente mostra o erro; status editável só sem ligação; ambiente sem ticket abre o editor vazio.
- [x] Implementar; PASS. Commit: `feat(web): ticket e status editáveis no modal`

### Tarefa 4 — Branch e data dos serviços

**Arquivos:** `ServicesTable.tsx`.

- [x] Testes (falhando): salvar a branch sem tocar a data grava o deploy como agora; apagar a branch limpa a data; data em horário local; detectado e "Restaurar" como hoje; a tabela não rola na horizontal.
- [x] Implementar; PASS. Commit: `feat(web): branch e data editáveis na tabela de serviços`

### Tarefa 5 — Uso pelo status

**Arquivos:** criar `inline/UsageMenu.tsx`; `EnvModal.tsx` (lateral).

- [x] Testes (falhando): o menu tem "Livre" e "Em uso" com o atual marcado, pelo teclado; livre → em uso sem Dev mostra "Informe o Dev antes de marcar o ambiente em uso."; passar a Livre não apaga ticket, Dev e QA; reservado e bloqueado avisam que é o uso por baixo e o status exibido não muda.
- [x] Implementar; PASS. Commit: `feat(web): trocar o uso pelo status`

### Tarefa 6 — Saem o "Editar" e o formulário

**Arquivos:** apagar `EditForm.tsx` e `useEditSession.ts`; alterar `EnvActions.tsx`, `EnvModal.tsx` (sem rodapé nem "Descartar alterações?"), `board/BoardPage.tsx` e `lib/urlState.ts` (sai `acao=editar`), `board/TicketNotice.tsx` e `pages/dev/Vitrine.tsx`.

- Textos do aviso de ticket: "Para trocar o ticket, clique nele em “Ligado a”." e "Escolha o ticket em “Ligado a”.".
- O foco que ia ao "Editar" quando um botão some passa a ir ao "Fechar".

- [x] Testes (falhando): sem botão "Editar"; link antigo com `?acao=editar` só abre o modal; fechar com campo alterado salva e fecha, e com erro fica aberto; casos de `EditForm.test.tsx` que ainda valem passam para os testes dos campos.
- [x] Implementar; PASS. Commit: `feat(web): remove o formulário de editar o ambiente`

### Tarefa 7 — Ponta a ponta, spec e entrega

- [x] `e2e/environment-edit.spec.ts` reescrito para os campos; ajustar `board.spec.ts`, `blocks.spec.ts` e `ticket-from-deploy.spec.ts`.
- [x] Spec fase 1 §7 (sai "Editar" da tabela de ações; "em uso exige Dev" no menu do status); nota na spec do modal; `SCREENS.md` e `COMPONENTS.md`; ADR 0016 passa a "aceita".
- [x] `pnpm gates --all`; no navegador (desktop e 375×740, só teclado e toque): clique duplo, recarregar no meio, outra aba mudando o mesmo campo, e o erro de envio rolando à vista; capturas em `test-results/homologacao/`.
- [x] Índices do backlog e estado desta história.

## Vindo de `pendencias.md` (história 20, 2026-12-08)

O aviso de envio que falhou com o modal já fechado tem texto genérico ("Não foi possível concluir o envio"); com o modal continuando aberto na falha, conferir se ainda há caminho até ele, e conferir no navegador, em 375×740, que o erro rola à vista (o jsdom só confere a chamada).

**Resultado (2026-12-24):** o caminho que sobra é voltar no navegador durante um envio que falha. Descartado: é raro, e o aviso ainda diz que o envio falhou.
