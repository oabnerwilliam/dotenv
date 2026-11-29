# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

| Origem | Pendência | Onde |
|---|---|---|
| PR #10 | Fechar um modal de projeto durante o envio e o pedido falhar não avisa nada. Pede um aviso fora do modal, ainda não desenhado. | `features/projects/*Modal.tsx` |
| Pedido do usuário (2026-11-28) | Troca rápida de conta no menu suspenso da equipe, no canto superior direito. Pede desenho e definição do comportamento; a spec lista no menu só Membros, Configurações e Sair. | `apps/web/src/app/layout/TeamMenu.tsx` |
| PR #18 (homologação) | Clicar no link de um projeto no menu lateral aberto deixa o foco no `body`, porque o link vira o item do projeto atual. | `apps/web/src/app/layout/SideNav.tsx` |
| História 06 (homologação) | Se outra pessoa arquiva o projeto com um modal de Configurações aberto e o envio é confirmado, a tela vira "Projeto não encontrado" e o foco vai para o `body`, o que o `SCREENS.md` pede para evitar. Comportamento da casca. | `apps/web/src/app/layout/` |
| História 06 (homologação) | Em tela baixa (375×740), a faixa de falha geral de um modal pode ficar fora da área visível. Resolver junto do aviso de falha dos modais. | `apps/web/src/features/settings/FormModal.tsx` |
| PR #19 (revisão) | Com várias equipes, criar uma equipe sendo já membro responderia 500; deveria ser um erro claro (ex.: 409). A proteção da conta depende de `memberships.user_id` ser único: se uma pessoa puder ter várias equipes, conferir a conta antiga antes do `saveUser`. | `apps/api/src/team/team.service.ts` |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| História 06 (dev-back) | Não há limite de ambientes por projeto (serviços têm 50). A spec não pede. Decidir se deve haver um limite e qual. | `apps/api/src/environments/environments.service.ts` |
| História 06 (revisão) | Edição em duas abas sobrescreve em silêncio: um formulário aberto antes da mudança de outra pessoa grava o valor antigo ao salvar (regras e modais de serviço e ambiente). Hoje vale a última gravação, como no plano. Decidir se deve avisar. | `apps/web/src/features/settings/` |
| PR #18 (homologação) | Equipe sem projeto: fechar "Novo projeto" em `/` durante o envio ainda leva ao projeto criado, e o foco se perde. Decidir se a tela deve ir ao projeto (com foco no título) ou ficar onde está. | `pages/HomePage.tsx` |

## Descartadas das revisões antigas (PRs #3 a #11)

Para consulta; reabrir se incomodar.

| Origem | Sugestão | Motivo |
|---|---|---|
| #5 | `EnvName` poucos pixels mais alto que nas telas | cosmético |
| #5 | Corpo do modal pequeno em tela muito baixa; duplo clique abre e fecha a camada | caso raro |
| #5 | CSS de produção com classes usadas só na vitrine | sem efeito para quem usa |
| #9 | Novas tentativas atrasam a faixa de erro em alguns segundos | comportamento intencional |
| #10 | Corrida ao arquivar leva a "não encontrado"; lista até 30 s desatualizada entre abas | caso raro, se corrige sozinho |
| #10 | "Voltar" do navegador muda a página por trás de "Novo projeto" | caso raro |
| #10 | Menu continua aberto depois de navegar em tela estreita | decisão D3 da história 05 |
| #11 | Enter duas vezes no botão principal fecha o modal | caso raro |
| #11 | Pessoa removida vê o board em cache até a próxima chamada | a API recusa as ações; o board da 07 atualiza a cada 30 s |
