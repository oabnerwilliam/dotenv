# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

| Origem | Pendência | Onde |
|---|---|---|
| PR #10 | A tela `/equipe/membros` não aparece se a lista de projetos falhar | `app/layout/AppShell.tsx` |
| PR #10 | Fechar um modal de projeto durante o envio e o pedido falhar não avisa nada | `features/projects/*Modal.tsx` |
| PR #11 | Ao remover o próprio acesso, se o novo `/me` falhar, o modal fica em "Removendo seu acesso…" | `features/members/RemoveMemberModal.tsx` |
| PR #11 | O que for digitado no e-mail durante o envio do convite é apagado no sucesso | `features/members/InviteForm.tsx` |

## Precisam de decisão

| Origem | Pendência |
|---|---|
| PR #11 | Quem troca o e-mail no Google continua com o antigo na lista de membros. Se houver convite pendente para o novo e a pessoa for removida, ela volta no próximo acesso. |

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
