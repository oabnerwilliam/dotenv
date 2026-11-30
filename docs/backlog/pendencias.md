# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

| Origem | Pendência | Onde |
|---|---|---|
| PR #10 | Fechar um modal de projeto durante o envio e o pedido falhar não avisa nada. Pede um aviso fora do modal, ainda não desenhado. | `features/projects/*Modal.tsx` |
| História 06 (homologação) | Em tela baixa (375×740), a faixa de falha geral de um modal pode ficar fora da área visível. Resolver junto do aviso de falha dos modais. | `apps/web/src/features/settings/FormModal.tsx` |
| PR #19 (revisão) | Com várias equipes, criar uma equipe sendo já membro responderia 500; deveria ser um erro claro (ex.: 409). A proteção da conta depende de `memberships.user_id` ser único: se uma pessoa puder ter várias equipes, conferir a conta antiga antes do `saveUser`. | `apps/api/src/team/team.service.ts` |
| História 07 (revisão) | Sem rede, as outras consultas (projetos, Configurações, conta, membros) ficam em pausa sem avisar. O board foi corrigido na 07. | `apps/web/src/lib/` e `features/*/use*.ts` |
| História 07 (designer) | Criar ambiente pelo "Novo" de outra coluna faz o card aparecer em "Livres", às vezes fora da tela, sem anúncio. Sugestão: anunciar ":nome criado em Livres.". | `apps/web/src/features/board/BoardPage.tsx` |
| PR da história 17 (revisão) | Sem rede e com o token vencido, a saída leva cerca de 30 s. Nesse tempo as outras abas ainda listam a conta que está saindo, e fechar ou recarregar a aba a deixa salva no navegador. Ruim em computador compartilhado. | `apps/web/src/lib/accountActions.ts`, `lib/supabase.ts` |
| PR da história 17 (revisão) | Uma sessão pode ficar guardada fora da lista (ninguém a vê nem encerra) se a aba fechar entre a volta do Google e o registro da conta, ou durante a revogação da chave antiga de uma conta repetida. Uma varredura no boot resolveria, mas precisa de desenho próprio. | `apps/web/src/lib/accounts.ts`, `lib/auth.tsx` |
| PR da história 17 (revisão) | Com uma conta só e duas abas, "Sair" numa delas não impede a outra de guardar o endereço em que estava: quem entrar por ela, mesmo com outra conta, cai nessa página. Contraria em parte o critério de não levar o destino de uma conta para outra; os dados continuam protegidos pela API. Pede que a outra aba distinga saída voluntária de sessão expirada. Registrado por decisão do usuário. | `apps/web/src/lib/auth.tsx`, `app/RequireMember.tsx` |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| História 06 (dev-back) | Não há limite de ambientes por projeto (serviços têm 50). A spec não pede. Decidir se deve haver um limite e qual. Desde a 07, o board devolve todos de uma vez, a cada 30 s por aba. | `apps/api/src/environments/environments.service.ts` |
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
