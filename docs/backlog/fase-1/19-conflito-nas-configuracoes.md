# 19 — Aviso de conflito nas Configurações

**Estado:** concluída (aguardando merge) · **Depende de:** 08 · **Spec:** §6, §8 · **Origem:** história 06 (revisão), decidido na revisão das pendências de 2026-12-01

Como membro, quero ser avisado quando outra pessoa mudou o que estou editando, para não apagar a mudança dela.

## Problema
Um formulário aberto antes da mudança de outra pessoa grava o valor antigo ao salvar (regras e modais de serviço e ambiente, em `apps/web/src/features/settings/`). Vale a última gravação.

## Critérios de aceite
- [x] Salvar regras, serviço ou ambiente alterado por outra pessoa depois da abertura do formulário é recusado com aviso, sem sobrescrever.
- [x] O que foi digitado fica preservado até a pessoa decidir recarregar.
- [x] O aviso segue o da edição do ambiente (história 08).

## Plano de implementação

Decidido com o usuário em 2026-12-08: contador de versão (como na edição do ambiente, ADR 0006), e reordenar serviços **não** conta como edição.

### Decisões
| # | Assunto | Decisão |
|---|---|---|
| D1 | Como a API percebe o conflito | Uma coluna de versão por cadastro, que sobe a cada gravação: `projects.rules_version` (regras), `services.version` e `environments.settings_version` (cadastro). O ambiente ganhou coluna própria porque `environments.version` é a da edição dos dados (história 08): assim as duas edições não se recusam entre si. |
| D2 | Contrato | Corpo de `PUT rules`, `PATCH services/:id` e `PATCH environments/:env` leva `version` (obrigatório; faltar é 400 no campo). As respostas e as listas passam a trazer a versão (`version`, `version`, `settingsVersion`). A criação não usa versão. |
| D3 | Atomicidade | Serviço e ambiente: conferência e gravação na transação com o projeto travado (`lockProject`), e a versão também vai no `where` do update. Regras: um comando só, com a versão no `where`; sem linha alterada, a API separa "projeto sumiu" (404) de "versão velha" (409 `VERSION_CONFLICT`). |
| D4 | Versão velha sem mudança | Também é recusada (igual à 08), e a conferência da versão vem antes da do nome repetido. |
| D5 | Reordenar | Não sobe a versão do serviço. |
| D6 | Interface | Faixa "Outra pessoa alterou este serviço / este ambiente / as regras" (igual à do drawer), com "Recarregar"; o foco vai ao botão. O que foi digitado fica até recarregar; recarregar busca a lista de novo e troca o formulário e a versão-base. Se o item sumiu, a faixa diz que ele não existe mais. Descartar (regras) também limpa a faixa. |

### Passos feitos
1. `packages/shared/src/settings.ts`: `version` nas respostas; `serviceUpdateSchema`, `environmentUpdateSchema`, `rulesUpdateSchema`.
2. Migração `20261208120000_versao_das_configuracoes` (colunas com padrão 0, sem mexer em RLS).
3. API: `RulesService.update`, `ProjectServicesService.update`, `EnvironmentsService.update`; testes de integração (versão sobe, 409, sem mudança, corrida, 400 sem versão, reordenar, cadastro × dados do ambiente).
4. Web: `useConflict`, `ConflictBanner`; `ServiceModal`, `EnvironmentModal` e `RulesPanel` com a versão-base; testes de tela; mock `settingsBackend` com versões.
5. Design: `App-Config-Servico-Conflito`, `-Ambiente-Conflito`, `-Regras-Conflito` (em `SCREENS.md`).
6. e2e: `settings.spec.ts` (serviço e regras, outra pessoa gravando no banco).

### Limites conhecidos
- O nome do projeto (renomear) e as conexões do projeto não têm versão: a história cobre regras, serviço e ambiente.
- A importação cria itens novos e não é afetada.
