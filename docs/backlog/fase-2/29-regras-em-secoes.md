# 29 — Regras em seções, com a liberação automática no topo

**Estado:** concluída (2026-12-25, [PR #159](https://github.com/oabnerwilliam/dotenv/pull/159); plano aprovado em 2026-12-23) · **Branch:** `feat/f2-29-regras-em-secoes` · **Depende de:** 12 (concluída) · **Vem antes de:** 26 · **Spec:** fase 2, §7 (Configurações > Regras) · **Tela:** alterada (Configurações > Regras) · **Só front** (sem mudança na API, no contrato ou no banco) · **Pedido do usuário em 2026-12-23**

Como admin de um projeto, quero salvar cada grupo de regras no seu lugar, na ordem em que um depende do outro, para entender que a liberação por status precisa da chave do projeto salva.

## O problema

Os status só podem ser listados depois de a chave do projeto estar **salva**, mas há um único "Salvar alterações" para a página toda. Quem abre a página não percebe essa ordem. E a liberação automática, a regra mais importante, fica embaixo do padrão do código e do prazo.

## Decisões (usuário, 2026-12-23)

1. **Três seções, cada uma com o seu salvar**, nesta ordem:

| Seção | O que tem | Botão |
|---|---|---|
| Projeto no gerenciador | chave do projeto | "Salvar chave" |
| Liberação automática | os dois interruptores e os status | "Salvar liberação" |
| Branches e reserva | consistência, padrão do ticket (e a sugestão), prazo padrão | "Salvar" (nome acessível "Salvar branches e reserva") |

2. **Sem chave salva, "Liberar quando o ticket mudar de status" fica desativado**, com o motivo à vista. Sem conexão de tarefas, também, com o motivo próprio. Se já estiver ligado, continua podendo ser desligado.

### Escolhas do plano

- Cada seção tem o seu "Descartar", a sua confirmação e o seu aviso de conflito. A pergunta ao sair vale para qualquer seção alterada.
- Motivos, exatos: "Salve a chave do projeto em “Projeto no gerenciador” para ligar." e "Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.".
- Confirmações: "Chave salva.", "Liberação salva." e "Regras salvas.".
- A história 26 entra como seção "Automações", entre "Liberação automática" e "Branches e reserva".

### Ajustes aprovados antes de implementar (2026-12-25)

- Cada seção tem um formulário só com os seus campos (no lugar do `keepDirtyValues` previsto na tarefa 2).
- Mudança de outro admin nos campos de uma seção alterada vira aviso de conflito, sem sobrescrever.
- Apagar a chave com a liberação salva como ligada: o erro aparece na própria seção da chave.
- Sem chave e sem conexão de tarefas, o motivo mostrado é o da conexão.
- Visual: três caixas, escolhido entre dois protótipos.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, com TDD; o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** três formulários independentes sobre o mesmo `PUT rules`.

**Arquitetura:** cada seção envia as regras salvas com os **seus** campos por cima, e a `version` salva. O que uma seção salvou vira a base das outras, sem apagar o que elas têm digitado.

**Tecnologias:** React, React Hook Form, React Query, Vitest, Playwright.

### Restrições globais

- Nada muda em `apps/api` nem em `packages/shared`. Cada seção valida `{ ...salvo, ...campos }` com o `rulesSchema` de hoje.
- Só componentes e tokens existentes; o interruptor desativado usa o `readOnly` do `Switch`, com `describedBy` no motivo.
- Membro vê tudo desativado, sem botões (como hoje).

### Foco da revisão

1. Salvar uma seção com outra alterada: o que está digitado na outra **não é enviado nem perdido**.
2. Salvar duas seções em seguida: nenhum conflito falso (com um envio em andamento, os outros botões esperam).
3. Outro admin grava enquanto uma seção está alterada: 409, aviso na seção, "Recarregar" traz o atual.
4. Apagar a chave com a liberação por status salva como ligada: a API recusa e o erro aparece no campo da chave.
5. Liberação por status já ligada e projeto que perdeu a conexão: dá para desligar.

### Tarefa 1 — Telas

- [x] Atualizar `docs/design/screens/App-Config-Regras-Liberacao.html` e `-Liberacao-Desligada.html` (três seções; interruptor desativado com o motivo; desktop e 375px), `SCREENS.md` ("Painel Regras") e `COMPONENTS.md`.
- [x] Commit: `docs(design): regras em três seções`

### Tarefa 2 — Seções

**Arquivos:** criar `features/settings/useRulesSection.ts`, `RulesSection.tsx` (moldura: título, formulário, botões, confirmação, conflito), `TrackerKeySection.tsx`, `ReleaseSection.tsx` (de `ReleaseRulesFields.tsx`, que sai) e `BranchRulesSection.tsx`; `RulesPanel.tsx` só as compõe e guarda a pergunta ao sair (`useLeaveGuard`). Testes: `__tests__/RulesPanel.test.tsx` e `RulesRelease.test.tsx`.

**Produz:**

```ts
// Os campos da seção, na ordem da tela: o foco vai ao primeiro recusado.
useRulesSection(fields: readonly (keyof Rules)[], options: {
  rules: RulesResponse;            // a última consulta
  savedByMe: RulesResponse | null; // o último salvo por qualquer seção desta tela
  onSaved: (saved: RulesResponse) => void;
  busy: boolean;                   // outra seção está enviando
});
```

- [x] Testes (falhando): os três títulos, nesta ordem; salvar uma seção envia o `PUT` com os valores salvos das outras, e o rascunho delas continua na tela; salvar outra em seguida usa a `version` nova, sem conflito; envio em andamento desativa os demais botões; interruptor desativado com o motivo sem chave salva, com chave só digitada e sem conexão; habilita depois de "Salvar chave" e os status aparecem; ligado continua desligável; conflito e erro de campo na seção certa; sair com qualquer seção alterada pergunta; membro sem botões.
- [x] Implementar (conferir `reset(…, { keepDirtyValues: true })` na versão instalada do React Hook Form); testes em PASS.
- [x] Commit: `feat(web): regras em seções com salvar próprio`

### Tarefa 3 — Ponta a ponta e entrega

- [x] `e2e/settings.spec.ts`: salvar a chave, ligar a liberação, escolher um status, salvar e recarregar; os testes de conflito, saída e axe passam a usar as seções.
- [x] `pnpm gates e2e/settings.spec.ts`; conferir no navegador (desktop e 375px, só teclado), com capturas em `test-results/homologacao/` para o PR.
- [x] Índices do backlog e estado desta história; na [26](26-liga-desliga-das-automacoes.md), conferir que o bloco "Automações" virou seção.
